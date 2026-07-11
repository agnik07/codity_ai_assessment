import { Injectable, NotFoundException } from '@nestjs/common';
import { WorkerStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { RegisterWorkerDto, HeartbeatDto } from './dto/worker.dto';
import { PaginationQueryDto, paginate, paginatedResponse } from '../common/dto/pagination.dto';

@Injectable()
export class WorkersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async register(dto: RegisterWorkerDto) {
    const worker = await this.prisma.worker.create({
      data: {
        name: dto.name,
        hostname: dto.hostname,
        concurrency: dto.concurrency ?? 5,
        metadata: dto.metadata as Prisma.InputJsonValue,
        status: WorkerStatus.ONLINE,
        lastHeartbeatAt: new Date(),
      },
    });

    await this.redis.setHeartbeat(worker.id, {
      name: worker.name,
      status: worker.status,
      registeredAt: worker.registeredAt,
    });

    await this.redis.publishEvent('worker:registered', { workerId: worker.id });
    return worker;
  }

  async heartbeat(workerId: string, dto: HeartbeatDto) {
    const worker = await this.prisma.worker.findUnique({ where: { id: workerId } });
    if (!worker) {
      throw new NotFoundException('Worker not found');
    }

    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.worker.update({
        where: { id: workerId },
        data: {
          lastHeartbeatAt: now,
          status: WorkerStatus.ONLINE,
        },
      }),
      this.prisma.workerHeartbeat.create({
        data: {
          workerId,
          cpuUsage: dto.cpuUsage,
          memoryUsage: dto.memoryUsage,
          activeJobs: dto.activeJobs ?? 0,
        },
      }),
    ]);

    await this.redis.setHeartbeat(workerId, {
      ...dto,
      lastHeartbeatAt: now.toISOString(),
      status: WorkerStatus.ONLINE,
    });

    return { ok: true, timestamp: now };
  }

  async drain(workerId: string) {
    return this.prisma.worker.update({
      where: { id: workerId },
      data: { status: WorkerStatus.DRAINING },
    });
  }

  async offline(workerId: string) {
    await this.redis.getClient().del(`worker:heartbeat:${workerId}`);
    return this.prisma.worker.update({
      where: { id: workerId },
      data: { status: WorkerStatus.OFFLINE },
    });
  }

  async findAll(query: PaginationQueryDto) {
    const { page = 1, limit = 20 } = query;

    const [data, total] = await Promise.all([
      this.prisma.worker.findMany({
        ...paginate(page, limit),
        orderBy: { lastHeartbeatAt: 'desc' },
        include: {
          _count: { select: { jobs: true, executions: true } },
        },
      }),
      this.prisma.worker.count(),
    ]);

    const enriched = await Promise.all(
      data.map(async (worker) => {
        const cached = await this.redis.getHeartbeat(worker.id);
        return { ...worker, cachedHeartbeat: cached };
      }),
    );

    return paginatedResponse(enriched, total, page, limit);
  }

  async findOne(id: string) {
    const worker = await this.prisma.worker.findUnique({
      where: { id },
      include: {
        heartbeats: { orderBy: { timestamp: 'desc' }, take: 20 },
        _count: { select: { jobs: true, executions: true } },
      },
    });
    if (!worker) {
      throw new NotFoundException('Worker not found');
    }
    const cachedHeartbeat = await this.redis.getHeartbeat(id);
    return { ...worker, cachedHeartbeat };
  }
}
