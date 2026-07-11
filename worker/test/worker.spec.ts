import { ApiClient } from '../src/api-client';
import { Worker } from '../src/worker';

jest.mock('../src/api-client');

describe('Worker lifecycle', () => {
  const mockApi = {
    registerWorker: jest.fn().mockResolvedValue({ id: 'worker-test-1' }),
    claimJob: jest.fn().mockResolvedValue(null),
    sendHeartbeat: jest.fn().mockResolvedValue({ ok: true }),
    drainWorker: jest.fn().mockResolvedValue({}),
    setOffline: jest.fn().mockResolvedValue({}),
    startExecution: jest.fn(),
    completeExecution: jest.fn(),
    failExecution: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (ApiClient as jest.MockedClass<typeof ApiClient>).mockImplementation(
      () => mockApi as unknown as ApiClient,
    );
  });

  it('should register worker on start', async () => {
    const worker = new Worker({
      apiBaseUrl: 'http://localhost:3000',
      name: 'test-worker',
      concurrency: 2,
      pollIntervalMs: 60000,
      heartbeatIntervalMs: 60000,
    });

    await worker.start();

    expect(mockApi.registerWorker).toHaveBeenCalledWith(
      'test-worker',
      expect.any(String),
      2,
    );
  });

  it('should handle claim errors without crashing', async () => {
    mockApi.claimJob.mockRejectedValueOnce(new Error('Network error'));

    const worker = new Worker({
      apiBaseUrl: 'http://localhost:3000',
      name: 'test-worker-2',
      concurrency: 1,
      pollIntervalMs: 50,
      heartbeatIntervalMs: 60000,
    });

    await worker.start();
    await new Promise((r) => setTimeout(r, 100));

    expect(mockApi.registerWorker).toHaveBeenCalled();
  });
});
