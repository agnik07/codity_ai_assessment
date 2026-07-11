import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview(organizationId: string) {
    const [
      totalJobs,
      runningJobs,
      completedJobs,
      failedJobs,
      deadLetterJobs,
      activeWorkers,
      queueCount,
    ] = await Promise.all([
      this.prisma.job.count({
        where: { queue: { project: { organizationId } } },
      }),
      this.prisma.job.count({
        where: {
          queue: { project: { organizationId } },
          status: { in: ['CLAIMED', 'RUNNING'] },
        },
      }),
      this.prisma.job.count({
        where: { queue: { project: { organizationId } }, status: 'COMPLETED' },
      }),
      this.prisma.job.count({
        where: { queue: { project: { organizationId } }, status: 'FAILED' },
      }),
      this.prisma.deadLetterQueue.count({
        where: { queue: { project: { organizationId } } },
      }),
      this.prisma.worker.count({ where: { status: 'ONLINE' } }),
      this.prisma.queue.count({
        where: { project: { organizationId } },
      }),
    ]);

    const avgDuration = await this.prisma.jobExecution.aggregate({
      where: {
        status: 'COMPLETED',
        job: { queue: { project: { organizationId } } },
      },
      _avg: { durationMs: true },
    });

    return {
      totalJobs,
      runningJobs,
      completedJobs,
      failedJobs,
      deadLetterJobs,
      activeWorkers,
      queueCount,
      successRate: totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0,
      avgDurationMs: avgDuration._avg.durationMs,
    };
  }

  async getThroughput(organizationId: string, hours = 24) {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const executions = await this.prisma.jobExecution.findMany({
      where: {
        completedAt: { gte: since },
        job: { queue: { project: { organizationId } } },
      },
      select: {
        status: true,
        completedAt: true,
        durationMs: true,
      },
    });

    const hourlyBuckets: Record<string, { completed: number; failed: number }> = {};

    for (const exec of executions) {
      if (!exec.completedAt) continue;
      const hour = exec.completedAt.toISOString().slice(0, 13);
      if (!hourlyBuckets[hour]) {
        hourlyBuckets[hour] = { completed: 0, failed: 0 };
      }
      if (exec.status === 'COMPLETED') {
        hourlyBuckets[hour].completed++;
      } else if (exec.status === 'FAILED') {
        hourlyBuckets[hour].failed++;
      }
    }

    return Object.entries(hourlyBuckets)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([hour, counts]) => ({ hour, ...counts }));
  }

  async getQueueHealth(organizationId: string) {
    const queues = await this.prisma.queue.findMany({
      where: { project: { organizationId } },
      include: {
        _count: { select: { jobs: true, deadLetters: true } },
      },
    });

    const health = await Promise.all(
      queues.map(async (queue) => {
        const statusCounts = await this.prisma.job.groupBy({
          by: ['status'],
          where: { queueId: queue.id },
          _count: { status: true },
        });

        return {
          id: queue.id,
          name: queue.name,
          paused: queue.paused,
          jobCount: queue._count.jobs,
          deadLetterCount: queue._count.deadLetters,
          statusBreakdown: Object.fromEntries(
            statusCounts.map((s) => [s.status, s._count.status]),
          ),
        };
      }),
    );

    return health;
  }
}
