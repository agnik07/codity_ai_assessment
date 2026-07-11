import axios, { AxiosInstance } from 'axios';

export interface ClaimResult {
  job: {
    id: string;
    name: string;
    payload: Record<string, unknown>;
    retryCount: number;
    maxRetries: number;
    queueId: string;
  };
  executionId: string;
}

export class ApiClient {
  private readonly client: AxiosInstance;

  constructor(baseUrl: string) {
    this.client = axios.create({
      baseURL: baseUrl,
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  async registerWorker(name: string, hostname: string, concurrency: number) {
    const { data } = await this.client.post('/workers/register', {
      name,
      hostname,
      concurrency,
    });
    return data;
  }

  async sendHeartbeat(
    workerId: string,
    stats: { cpuUsage?: number; memoryUsage?: number; activeJobs: number },
  ) {
    const { data } = await this.client.post(`/workers/${workerId}/heartbeat`, stats);
    return data;
  }

  async drainWorker(workerId: string) {
    await this.client.post(`/workers/${workerId}/drain`);
  }

  async setOffline(workerId: string) {
    await this.client.post(`/workers/${workerId}/offline`);
  }

  async claimJob(workerId: string, queueIds?: string[]): Promise<ClaimResult | null> {
    const { data } = await this.client.post('/execution/claim', {
      workerId,
      queueIds,
    });
    return data;
  }

  async startExecution(executionId: string, workerId: string) {
    const { data } = await this.client.post(
      `/execution/${executionId}/start`,
      { workerId },
    );
    return data;
  }

  async completeExecution(
    executionId: string,
    workerId: string,
    result?: Record<string, unknown>,
  ) {
    const { data } = await this.client.post(
      `/execution/${executionId}/complete`,
      { workerId, result },
    );
    return data;
  }

  async failExecution(
    executionId: string,
    workerId: string,
    errorMessage: string,
  ) {
    const { data } = await this.client.post(
      `/execution/${executionId}/fail`,
      { workerId, errorMessage },
    );
    return data;
  }
}
