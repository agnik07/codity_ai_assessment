import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { JobStatus, JobType, Prisma } from '@prisma/client';
import * as cronParser from 'cron-parser';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateJobDto, CreateBatchJobsDto, JobFilterDto } from './dto/job.dto';
import { PaginationQueryDto, paginate, paginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async create(organizationId: string, dto: CreateJobDto) {
    await this.validateQueueAccess(dto.queueId, organizationId);

    if (dto.idempotencyKey) {
      const existing = await this.prisma.job.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) {
        return existing;
      }
    }

    this.validateJobTypeFields(dto);

    const { status, scheduledAt } = this.resolveInitialStatus(dto);
    const maxRetries = dto.maxRetries ?? 3;

    const job = await this.prisma.$transaction(async (tx) => {
      const created = await tx.job.create({
        data: {
          queueId: dto.queueId,
          name: dto.name,
          type: dto.type,
          status,
          payload: dto.payload as Prisma.InputJsonValue,
          priority: dto.priority ?? 0,
          scheduledAt,
          delayMs: dto.delayMs,
          cronExpression: dto.cronExpression,
          maxRetries,
          idempotencyKey: dto.idempotencyKey,
        },
      });

      if (dto.type === JobType.RECURRING && dto.cronExpression) {
        const nextRun = this.getNextCronRun(dto.cronExpression);
        await tx.scheduledJob.create({
          data: {
            jobId: created.id,
            cronExpression: dto.cronExpression,
            nextRunAt: nextRun,
          },
        });
      }

      await tx.jobLog.create({
        data: {
          jobId: created.id,
          level: 'INFO',
          message: `Job created with status ${status}`,
        },
      });

      return created;
    });

    await this.redis.publishEvent('job:created', {
      jobId: job.id,
      queueId: job.queueId,
      status: job.status,
    });

    return job;
  }

  async createBatch(organizationId: string, dto: CreateBatchJobsDto) {
    await this.validateQueueAccess(dto.queueId, organizationId);
    const batchId = uuidv4();

    const jobs = await this.prisma.$transaction(
      dto.jobs.map((jobDto) => {
        this.validateJobTypeFields(jobDto);
        const { status, scheduledAt } = this.resolveInitialStatus(jobDto);

        return this.prisma.job.create({
          data: {
            queueId: dto.queueId,
            name: jobDto.name,
            type: JobType.BATCH,
            status,
            payload: jobDto.payload as Prisma.InputJsonValue,
            priority: jobDto.priority ?? 0,
            scheduledAt,
            delayMs: jobDto.delayMs,
            batchId,
            maxRetries: jobDto.maxRetries ?? 3,
            idempotencyKey: jobDto.idempotencyKey,
          },
        });
      }),
    );

    await this.redis.publishEvent('job:batch_created', {
      batchId,
      count: jobs.length,
      queueId: dto.queueId,
    });

    return { batchId, jobs };
  }

  async findAll(organizationId: string, query: PaginationQueryDto, filters: JobFilterDto) {
    const { page = 1, limit = 20 } = query;
    const where: Prisma.JobWhereInput = {
      queue: { project: { organizationId } },
    };
    if (filters.queueId) where.queueId = filters.queueId;
    if (filters.status) where.status = filters.status;
    if (filters.type) where.type = filters.type;
    if (filters.batchId) where.batchId = filters.batchId;

    const [data, total] = await Promise.all([
      this.prisma.job.findMany({
        where,
        ...paginate(page, limit),
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        include: {
          queue: { select: { id: true, name: true } },
          worker: { select: { id: true, name: true } },
        },
      }),
      this.prisma.job.count({ where }),
    ]);

    return paginatedResponse(data, total, page, limit);
  }

  async findOne(id: string, organizationId: string) {
    const job = await this.prisma.job.findUnique({
      where: { id },
      include: {
        queue: { include: { project: true, retryPolicy: true } },
        worker: true,
        executions: { orderBy: { createdAt: 'desc' } },
        logs: { orderBy: { createdAt: 'asc' }, take: 100 },
        scheduled: true,
        deadLetter: true,
      },
    });
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    if (job.queue.project.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied');
    }
    return job;
  }

  async retry(id: string, organizationId: string) {
    const job = await this.findOne(id, organizationId);
    if (job.status !== JobStatus.FAILED && job.status !== JobStatus.DEAD_LETTER) {
      throw new BadRequestException('Only failed or dead letter jobs can be retried');
    }

    if (job.deadLetter) {
      await this.prisma.deadLetterQueue.delete({ where: { jobId: id } });
    }

    const updated = await this.prisma.job.update({
      where: { id },
      data: {
        status: JobStatus.QUEUED,
        retryCount: 0,
        failureReason: null,
        workerId: null,
        claimedAt: null,
        startedAt: null,
        completedAt: null,
      },
    });

    await this.redis.publishEvent('job:retried', { jobId: id });
    return updated;
  }

  async cancel(id: string, organizationId: string) {
    const job = await this.findOne(id, organizationId);
    if (job.status !== JobStatus.QUEUED && job.status !== JobStatus.SCHEDULED) {
      throw new BadRequestException('Only queued or scheduled jobs can be cancelled');
    }

    return this.prisma.job.update({
      where: { id },
      data: { status: JobStatus.FAILED, failureReason: 'Cancelled by user' },
    });
  }

  private async validateQueueAccess(queueId: string, organizationId: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
      include: { project: true },
    });
    if (!queue || queue.project.organizationId !== organizationId) {
      throw new ForbiddenException('Invalid queue');
    }
    return queue;
  }

  private validateJobTypeFields(
    dto: Pick<CreateJobDto, 'type' | 'delayMs' | 'scheduledAt' | 'cronExpression'>,
  ) {
    switch (dto.type) {
      case JobType.DELAYED:
        if (!dto.delayMs && dto.delayMs !== 0) {
          throw new BadRequestException('delayMs is required for DELAYED jobs');
        }
        break;
      case JobType.SCHEDULED:
        if (!dto.scheduledAt) {
          throw new BadRequestException('scheduledAt is required for SCHEDULED jobs');
        }
        break;
      case JobType.RECURRING:
        if (!dto.cronExpression) {
          throw new BadRequestException('cronExpression is required for RECURRING jobs');
        }
        try {
          cronParser.parseExpression(dto.cronExpression);
        } catch {
          throw new BadRequestException('Invalid cron expression');
        }
        break;
    }
  }

  private resolveInitialStatus(
    dto: Pick<CreateJobDto, 'type' | 'delayMs' | 'scheduledAt' | 'cronExpression'>,
  ): {
    status: JobStatus;
    scheduledAt: Date | null;
  } {
    const now = new Date();

    switch (dto.type) {
      case JobType.IMMEDIATE:
      case JobType.BATCH:
        return { status: JobStatus.QUEUED, scheduledAt: null };
      case JobType.DELAYED:
        return {
          status: JobStatus.SCHEDULED,
          scheduledAt: new Date(now.getTime() + (dto.delayMs ?? 0)),
        };
      case JobType.SCHEDULED:
        return {
          status: JobStatus.SCHEDULED,
          scheduledAt: new Date(dto.scheduledAt!),
        };
      case JobType.RECURRING:
        return {
          status: JobStatus.SCHEDULED,
          scheduledAt: this.getNextCronRun(dto.cronExpression!),
        };
      default:
        return { status: JobStatus.QUEUED, scheduledAt: null };
    }
  }

  private getNextCronRun(cronExpression: string): Date {
    const interval = cronParser.parseExpression(cronExpression);
    return interval.next().toDate();
  }
}
