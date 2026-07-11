import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionService } from '../src/execution/execution.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';

describe('ExecutionService - Atomic Claiming', () => {
  let executionService: ExecutionService;

  const mockJob = {
    id: 'job-1',
    name: 'test.success',
    payload: { message: 'test' },
    retryCount: 0,
    maxRetries: 3,
    queueId: 'queue-1',
    queue: { retryPolicy: null },
  };

  const mockTx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    job: { update: jest.fn() },
    jobExecution: { create: jest.fn() },
    jobLog: { create: jest.fn() },
  };

  const mockPrisma = {
    $transaction: jest.fn((fn) => fn(mockTx)),
    jobExecution: { findUnique: jest.fn() },
  };

  const mockRedis = {
    acquireLock: jest.fn().mockResolvedValue('lock-token'),
    releaseLock: jest.fn().mockResolvedValue(true),
    publishEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExecutionService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    executionService = module.get(ExecutionService);
    jest.clearAllMocks();
    mockRedis.acquireLock.mockResolvedValue('lock-token');
  });

  it('should return null when lock cannot be acquired', async () => {
    mockRedis.acquireLock.mockResolvedValue(null);

    const result = await executionService.claimNextJob('worker-1');
    expect(result).toBeNull();
  });

  it('should claim a job atomically', async () => {
    mockTx.$queryRaw.mockResolvedValue([{ id: 'job-1' }]);
    mockTx.job.update.mockResolvedValue(mockJob);
    mockTx.jobExecution.create.mockResolvedValue({ id: 'exec-1' });
    mockTx.jobLog.create.mockResolvedValue({});

    const result = await executionService.claimNextJob('worker-1');

    expect(result).not.toBeNull();
    expect(result!.job.id).toBe('job-1');
    expect(result!.executionId).toBe('exec-1');
    expect(mockRedis.releaseLock).toHaveBeenCalled();
  });

  it('should return null when no jobs available', async () => {
    mockTx.$queryRaw.mockResolvedValue([]);

    const result = await executionService.claimNextJob('worker-1');
    expect(result).toBeNull();
  });
});
