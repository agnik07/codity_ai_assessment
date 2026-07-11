import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { JobsService } from '../src/jobs/jobs.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';
import { JobType } from '@prisma/client';

describe('JobsService', () => {
  let jobsService: JobsService;

  const mockQueue = {
    id: 'queue-1',
    project: { organizationId: 'org-1' },
  };

  type MockTx = {
    queue: { findUnique: jest.Mock };
    job: {
      findUnique: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    jobLog: { create: jest.Mock };
    scheduledJob: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  const mockPrisma: MockTx = {
    queue: { findUnique: jest.fn() },
    job: {
      findUnique: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    jobLog: { create: jest.fn() },
    scheduledJob: { create: jest.fn() },
    $transaction: jest.fn((fn: (tx: MockTx) => unknown) => fn(mockPrisma)),
  };

  const mockRedis = {
    publishEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: RedisService, useValue: mockRedis },
      ],
    }).compile();

    jobsService = module.get(JobsService);
    jest.clearAllMocks();
    mockPrisma.queue.findUnique.mockResolvedValue(mockQueue);
  });

  describe('create immediate job', () => {
    it('should create an immediate job with QUEUED status', async () => {
      mockPrisma.job.findUnique.mockResolvedValue(null);
      mockPrisma.job.create.mockResolvedValue({
        id: 'job-1',
        status: 'QUEUED',
        type: JobType.IMMEDIATE,
        queueId: 'queue-1',
      });
      mockPrisma.jobLog.create.mockResolvedValue({});

      const result = await jobsService.create('org-1', {
        queueId: 'queue-1',
        name: 'test.success',
        type: JobType.IMMEDIATE,
        payload: { message: 'hello' },
      });

      expect(result.status).toBe('QUEUED');
      expect(mockRedis.publishEvent).toHaveBeenCalledWith(
        'job:created',
        expect.objectContaining({ jobId: 'job-1' }),
      );
    });
  });

  describe('create delayed job', () => {
    it('should create a delayed job with SCHEDULED status', async () => {
      mockPrisma.job.findUnique.mockResolvedValue(null);
      mockPrisma.job.create.mockResolvedValue({
        id: 'job-2',
        status: 'SCHEDULED',
        type: JobType.DELAYED,
      });
      mockPrisma.jobLog.create.mockResolvedValue({});

      const result = await jobsService.create('org-1', {
        queueId: 'queue-1',
        name: 'test.success',
        type: JobType.DELAYED,
        payload: {},
        delayMs: 5000,
      });

      expect(result.status).toBe('SCHEDULED');
    });

    it('should reject delayed job without delayMs', async () => {
      await expect(
        jobsService.create('org-1', {
          queueId: 'queue-1',
          name: 'test',
          type: JobType.DELAYED,
          payload: {},
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('create recurring job', () => {
    it('should reject invalid cron expression', async () => {
      await expect(
        jobsService.create('org-1', {
          queueId: 'queue-1',
          name: 'test',
          type: JobType.RECURRING,
          payload: {},
          cronExpression: 'invalid cron',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
