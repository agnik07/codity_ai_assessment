import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { QueuesService } from '../src/queues/queues.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';

describe('QueuesService', () => {
  let queuesService: QueuesService;

  const mockPrisma = {
    project: { findUnique: jest.fn() },
    queue: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
  };

  const mockRedis = { publishEvent: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QueuesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    queuesService = module.get(QueuesService);
    jest.clearAllMocks();
  });

  it('should create a queue', async () => {
    mockPrisma.project.findUnique.mockResolvedValue({
      id: 'proj-1',
      organizationId: 'org-1',
    });
    mockPrisma.queue.findUnique.mockResolvedValue(null);
    mockPrisma.queue.create.mockResolvedValue({
      id: 'queue-1',
      name: 'default',
      projectId: 'proj-1',
    });

    const result = await queuesService.create('org-1', {
      name: 'default',
      projectId: 'proj-1',
    });

    expect(result.name).toBe('default');
    expect(mockRedis.publishEvent).toHaveBeenCalled();
  });

  it('should reject duplicate queue name in project', async () => {
    mockPrisma.project.findUnique.mockResolvedValue({
      id: 'proj-1',
      organizationId: 'org-1',
    });
    mockPrisma.queue.findUnique.mockResolvedValue({ id: 'existing' });

    await expect(
      queuesService.create('org-1', {
        name: 'default',
        projectId: 'proj-1',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
