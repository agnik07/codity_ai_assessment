import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateQueueDto, UpdateQueueDto, QueueFilterDto } from './dto/queue.dto';
import { PaginationQueryDto, paginate, paginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class QueuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async create(organizationId: string, dto: CreateQueueDto) {
    const project = await this.prisma.project.findUnique({
      where: { id: dto.projectId },
    });
    if (!project || project.organizationId !== organizationId) {
      throw new ForbiddenException('Invalid project');
    }

    const existing = await this.prisma.queue.findUnique({
      where: {
        projectId_name: { projectId: dto.projectId, name: dto.name },
      },
    });
    if (existing) {
      throw new ConflictException('Queue name already exists in project');
    }

    const queue = await this.prisma.queue.create({
      data: {
        name: dto.name,
        projectId: dto.projectId,
        priority: dto.priority ?? 0,
        concurrencyLimit: dto.concurrencyLimit ?? 5,
        retryPolicyId: dto.retryPolicyId,
      },
      include: { retryPolicy: true },
    });

    await this.redis.publishEvent('queue:created', { queueId: queue.id });
    return queue;
  }

  async findAll(organizationId: string, query: PaginationQueryDto, filters: QueueFilterDto) {
    const { page = 1, limit = 20 } = query;
    const where: Record<string, unknown> = {
      project: { organizationId },
    };
    if (filters.projectId) where.projectId = filters.projectId;
    if (filters.paused !== undefined) where.paused = filters.paused;

    const [data, total] = await Promise.all([
      this.prisma.queue.findMany({
        where,
        ...paginate(page, limit),
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        include: {
          retryPolicy: true,
          _count: { select: { jobs: true } },
        },
      }),
      this.prisma.queue.count({ where }),
    ]);

    return paginatedResponse(data, total, page, limit);
  }

  async findOne(id: string, organizationId: string) {
    const queue = await this.prisma.queue.findUnique({
      where: { id },
      include: {
        project: true,
        retryPolicy: true,
        _count: { select: { jobs: true, deadLetters: true } },
      },
    });
    if (!queue) {
      throw new NotFoundException('Queue not found');
    }
    if (queue.project.organizationId !== organizationId) {
      throw new ForbiddenException('Access denied');
    }
    return queue;
  }

  async update(id: string, organizationId: string, dto: UpdateQueueDto) {
    await this.findOne(id, organizationId);
    const { projectId, ...data } = dto;
    return this.prisma.queue.update({
      where: { id },
      data,
      include: { retryPolicy: true },
    });
  }

  async pause(id: string, organizationId: string) {
    return this.update(id, organizationId, { paused: true });
  }

  async resume(id: string, organizationId: string) {
    return this.update(id, organizationId, { paused: false });
  }

  async getStatistics(id: string, organizationId: string) {
    await this.findOne(id, organizationId);

    const statusCounts = await this.prisma.job.groupBy({
      by: ['status'],
      where: { queueId: id },
      _count: { status: true },
    });

    const completed = await this.prisma.jobExecution.aggregate({
      where: { job: { queueId: id }, status: 'COMPLETED' },
      _avg: { durationMs: true },
      _count: true,
    });

    return {
      statusCounts: Object.fromEntries(
        statusCounts.map((s) => [s.status, s._count.status]),
      ),
      avgDurationMs: completed._avg.durationMs,
      totalExecutions: completed._count,
      deadLetterCount: await this.prisma.deadLetterQueue.count({
        where: { queueId: id },
      }),
    };
  }
}
