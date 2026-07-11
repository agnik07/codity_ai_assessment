import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import * as cronParser from 'cron-parser';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Cron(CronExpression.EVERY_30_SECONDS)
  async promoteScheduledJobs() {
    const lockToken = await this.redis.acquireLock('scheduler:promote', 25000);
    if (!lockToken) return;

    try {
      const now = new Date();

      const promoted = await this.prisma.job.updateMany({
        where: {
          status: 'SCHEDULED',
          scheduledAt: { lte: now },
          queue: { paused: false },
        },
        data: { status: 'QUEUED' },
      });

      if (promoted.count > 0) {
        this.logger.log(`Promoted ${promoted.count} scheduled jobs to QUEUED`);
        await this.redis.publishEvent('scheduler:promoted', {
          count: promoted.count,
        });
      }
    } finally {
      await this.redis.releaseLock('scheduler:promote', lockToken);
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async processRecurringJobs() {
    const lockToken = await this.redis.acquireLock('scheduler:recurring', 55000);
    if (!lockToken) return;

    try {
      const dueSchedules = await this.prisma.scheduledJob.findMany({
        where: {
          isActive: true,
          nextRunAt: { lte: new Date() },
        },
        include: { job: { include: { queue: true } } },
      });

      for (const schedule of dueSchedules) {
        if (schedule.job.queue.paused) continue;

        if (schedule.job.status === 'COMPLETED' || schedule.job.status === 'SCHEDULED') {
          await this.prisma.job.update({
            where: { id: schedule.jobId },
            data: { status: 'QUEUED', scheduledAt: schedule.nextRunAt },
          });

          const nextRun = cronParser
            .parseExpression(schedule.cronExpression)
            .next()
            .toDate();

          await this.prisma.scheduledJob.update({
            where: { id: schedule.id },
            data: { nextRunAt: nextRun },
          });
        }
      }
    } finally {
      await this.redis.releaseLock('scheduler:recurring', lockToken);
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cleanupStaleJobs() {
    const lockToken = await this.redis.acquireLock('scheduler:cleanup', 240000);
    if (!lockToken) return;

    try {
      const staleThreshold = new Date(Date.now() - 30 * 60 * 1000);

      const stale = await this.prisma.job.updateMany({
        where: {
          status: { in: ['CLAIMED', 'RUNNING'] },
          claimedAt: { lt: staleThreshold },
        },
        data: {
          status: 'QUEUED',
          workerId: null,
          claimedAt: null,
          startedAt: null,
        },
      });

      if (stale.count > 0) {
        this.logger.warn(`Requeued ${stale.count} stale jobs`);
      }
    } finally {
      await this.redis.releaseLock('scheduler:cleanup', lockToken);
    }
  }
}
