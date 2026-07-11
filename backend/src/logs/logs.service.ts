import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { LogLevel, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQueryDto, paginate, paginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class LogsService {
  constructor(private readonly prisma: PrismaService) {}

  async getRecentLogs(organizationId: string, query: PaginationQueryDto) {
    const { page = 1, limit = 50 } = query;
    const where = {
      job: { queue: { project: { organizationId } } },
    };

    const [data, total] = await Promise.all([
      this.prisma.jobLog.findMany({
        where,
        ...paginate(page, limit),
        orderBy: { createdAt: 'desc' },
        include: {
          job: { select: { id: true, name: true } },
        },
      }),
      this.prisma.jobLog.count({ where }),
    ]);

    return paginatedResponse(data, total, page, limit);
  }

  async getJobLogs(jobId: string, organizationId: string, query: PaginationQueryDto) {
    await this.assertJobAccess(jobId, organizationId);
    const { page = 1, limit = 50 } = query;

    const [data, total] = await Promise.all([
      this.prisma.jobLog.findMany({
        where: { jobId },
        ...paginate(page, limit),
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.jobLog.count({ where: { jobId } }),
    ]);

    return paginatedResponse(data, total, page, limit);
  }

  async getDeadLetterEntries(
    organizationId: string,
    query: PaginationQueryDto,
    queueId?: string,
  ) {
    const { page = 1, limit = 20 } = query;
    const where: Prisma.DeadLetterQueueWhereInput = {
      queue: { project: { organizationId } },
    };
    if (queueId) where.queueId = queueId;

    const [data, total] = await Promise.all([
      this.prisma.deadLetterQueue.findMany({
        where,
        ...paginate(page, limit),
        orderBy: { movedAt: 'desc' },
        include: {
          job: { select: { id: true, name: true, type: true, retryCount: true } },
          queue: { select: { id: true, name: true } },
        },
      }),
      this.prisma.deadLetterQueue.count({ where }),
    ]);

    return paginatedResponse(data, total, page, limit);
  }

  private async assertJobAccess(jobId: string, organizationId: string) {
    const job = await this.prisma.job.findUnique({
      where: { id: jobId },
      include: { queue: { include: { project: true } } },
    });
    if (!job) {
      throw new NotFoundException('Job not found');
    }
    if (job.queue.project.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied');
    }
    return job;
  }

  async createLog(
    jobId: string,
    level: LogLevel,
    message: string,
    metadata?: Record<string, unknown>,
  ) {
    return this.prisma.jobLog.create({
      data: {
        jobId,
        level,
        message,
        metadata: metadata as Prisma.InputJsonValue,
      },
    });
  }
}
