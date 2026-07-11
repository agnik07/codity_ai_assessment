import { Injectable, Logger } from '@nestjs/common';
import { JobStatus, ExecutionStatus, RetryStrategy, Prisma } from '@prisma/client';
import * as cronParser from 'cron-parser';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { calculateRetryDelay } from '../common/utils/retry.util';

export interface ClaimJobResult {
  job: {
    id: string;
    name: string;
    payload: unknown;
    retryCount: number;
    maxRetries: number;
    queueId: string;
  };
  executionId: string;
}

@Injectable()
export class ExecutionService {
  private readonly logger = new Logger(ExecutionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * Atomically claim the next available job using MySQL row locking (SELECT FOR UPDATE).
   * Prevents duplicate execution across workers.
   */
  async claimNextJob(
    workerId: string,
    queueIds?: string[],
  ): Promise<ClaimJobResult | null> {
    const lockKey = `claim:${workerId}`;
    const lockToken = await this.redis.acquireLock(lockKey, 5000);
    if (!lockToken) {
      return null;
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const now = new Date();

          // Promote scheduled jobs whose time has arrived
          await tx.$executeRaw`
            UPDATE jobs j
            INNER JOIN queues q ON j.queue_id = q.id
            SET j.status = 'QUEUED', j.updated_at = NOW()
            WHERE j.status = 'SCHEDULED'
              AND j.scheduled_at <= ${now}
              AND q.paused = false
              ${queueIds?.length ? Prisma.sql`AND j.queue_id IN (${Prisma.join(queueIds)})` : Prisma.empty}
          `;

          const queueFilter = queueIds?.length
            ? Prisma.sql`AND j.queue_id IN (${Prisma.join(queueIds)})`
            : Prisma.empty;

          const candidates = await tx.$queryRaw<{ id: string }[]>`
            SELECT j.id
            FROM jobs j
            INNER JOIN queues q ON j.queue_id = q.id
            WHERE j.status = 'QUEUED'
              AND q.paused = false
              AND (
                SELECT COUNT(*)
                FROM jobs j2
                WHERE j2.queue_id = j.queue_id
                  AND j2.status IN ('CLAIMED', 'RUNNING')
              ) < q.concurrency_limit
              ${queueFilter}
            ORDER BY j.priority DESC, j.created_at ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          `;

          if (!candidates.length) {
            return null;
          }

          const jobId = candidates[0].id;

          const job = await tx.job.update({
            where: { id: jobId },
            data: {
              status: JobStatus.CLAIMED,
              workerId,
              claimedAt: now,
            },
            include: {
              queue: { include: { retryPolicy: true } },
            },
          });

          const execution = await tx.jobExecution.create({
            data: {
              jobId: job.id,
              workerId,
              status: ExecutionStatus.PENDING,
              attempt: job.retryCount + 1,
            },
          });

          await tx.jobLog.create({
            data: {
              jobId: job.id,
              level: 'INFO',
              message: `Job claimed by worker ${workerId}`,
              metadata: { workerId, executionId: execution.id },
            },
          });

          await this.redis.publishEvent('job:claimed', {
            jobId: job.id,
            workerId,
            executionId: execution.id,
          });

          return {
            job: {
              id: job.id,
              name: job.name,
              payload: job.payload,
              retryCount: job.retryCount,
              maxRetries: job.maxRetries,
              queueId: job.queueId,
            },
            executionId: execution.id,
          };
        },
        { isolationLevel: 'ReadCommitted', timeout: 10000 },
      );
    } finally {
      await this.redis.releaseLock(lockKey, lockToken);
    }
  }

  async startExecution(executionId: string, workerId: string) {
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      const execution = await tx.jobExecution.update({
        where: { id: executionId },
        data: {
          status: ExecutionStatus.RUNNING,
          startedAt: now,
        },
      });

      await tx.job.update({
        where: { id: execution.jobId },
        data: {
          status: JobStatus.RUNNING,
          startedAt: now,
        },
      });

      await tx.jobLog.create({
        data: {
          jobId: execution.jobId,
          level: 'INFO',
          message: 'Job execution started',
          metadata: { workerId, executionId },
        },
      });

      await this.redis.publishEvent('job:running', {
        jobId: execution.jobId,
        workerId,
        executionId,
      });

      return execution;
    });
  }

  async completeExecution(
    executionId: string,
    workerId: string,
    result?: Record<string, unknown>,
  ) {
    const now = new Date();

    const execution = await this.prisma.jobExecution.findUnique({
      where: { id: executionId },
      include: { job: { include: { scheduled: true } } },
    });
    if (!execution) {
      throw new Error('Execution not found');
    }

    const durationMs = execution.startedAt
      ? now.getTime() - execution.startedAt.getTime()
      : 0;

    await this.prisma.$transaction(async (tx) => {
      await tx.jobExecution.update({
        where: { id: executionId },
        data: {
          status: ExecutionStatus.COMPLETED,
          completedAt: now,
          durationMs,
          result: result as Prisma.InputJsonValue,
        },
      });

      await tx.job.update({
        where: { id: execution.jobId },
        data: {
          status: JobStatus.COMPLETED,
          completedAt: now,
        },
      });

      await tx.jobLog.create({
        data: {
          jobId: execution.jobId,
          level: 'INFO',
          message: `Job completed in ${durationMs}ms`,
          metadata: { workerId, executionId, durationMs },
        },
      });

      // Handle recurring jobs - schedule next run
      if (execution.job.scheduled?.isActive && execution.job.cronExpression) {
        const nextRun = cronParser
          .parseExpression(execution.job.cronExpression)
          .next()
          .toDate();

        await tx.job.update({
          where: { id: execution.jobId },
          data: {
            status: JobStatus.SCHEDULED,
            scheduledAt: nextRun,
            workerId: null,
            claimedAt: null,
            startedAt: null,
            completedAt: null,
            retryCount: 0,
          },
        });

        await tx.scheduledJob.update({
          where: { jobId: execution.jobId },
          data: { nextRunAt: nextRun, lastRunAt: now },
        });
      }
    });

    await this.redis.publishEvent('job:completed', {
      jobId: execution.jobId,
      workerId,
      executionId,
      durationMs,
    });
  }

  async failExecution(
    executionId: string,
    workerId: string,
    errorMessage: string,
  ) {
    const now = new Date();

    const execution = await this.prisma.jobExecution.findUnique({
      where: { id: executionId },
      include: {
        job: {
          include: {
            queue: { include: { retryPolicy: true } },
          },
        },
      },
    });
    if (!execution) {
      throw new Error('Execution not found');
    }

    const job = execution.job;
    const retryPolicy = job.queue.retryPolicy;
    const maxRetries = retryPolicy?.maxRetries ?? job.maxRetries;
    const newRetryCount = job.retryCount + 1;

    const durationMs = execution.startedAt
      ? now.getTime() - execution.startedAt.getTime()
      : 0;

    await this.prisma.$transaction(async (tx) => {
      await tx.jobExecution.update({
        where: { id: executionId },
        data: {
          status: ExecutionStatus.FAILED,
          completedAt: now,
          durationMs,
          errorMessage,
        },
      });

      if (newRetryCount <= maxRetries && retryPolicy) {
        const delay = calculateRetryDelay(
          retryPolicy.strategy,
          newRetryCount,
          retryPolicy.baseDelayMs,
          retryPolicy.maxDelayMs,
          retryPolicy.multiplier,
        );

        const scheduledAt = new Date(now.getTime() + delay);

        await tx.job.update({
          where: { id: job.id },
          data: {
            status: JobStatus.SCHEDULED,
            retryCount: newRetryCount,
            failureReason: errorMessage,
            scheduledAt,
            workerId: null,
            claimedAt: null,
            startedAt: null,
          },
        });

        await tx.jobLog.create({
          data: {
            jobId: job.id,
            level: 'WARN',
            message: `Job failed, retry ${newRetryCount}/${maxRetries} scheduled in ${delay}ms`,
            metadata: { workerId, executionId, errorMessage, delay },
          },
        });
      } else {
        await tx.job.update({
          where: { id: job.id },
          data: {
            status: JobStatus.DEAD_LETTER,
            retryCount: newRetryCount,
            failureReason: errorMessage,
            completedAt: now,
          },
        });

        await tx.deadLetterQueue.create({
          data: {
            jobId: job.id,
            queueId: job.queueId,
            reason: errorMessage,
            originalStatus: JobStatus.FAILED,
            payload: job.payload as Prisma.InputJsonValue,
          },
        });

        await tx.jobLog.create({
          data: {
            jobId: job.id,
            level: 'ERROR',
            message: `Job moved to dead letter queue after ${newRetryCount} attempts`,
            metadata: { workerId, executionId, errorMessage },
          },
        });
      }
    });

    await this.redis.publishEvent('job:failed', {
      jobId: job.id,
      workerId,
      executionId,
      errorMessage,
      retryCount: newRetryCount,
    });
  }
}
