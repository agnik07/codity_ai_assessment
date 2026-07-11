import os from 'os';
import { ApiClient, ClaimResult } from './api-client';
import { getHandler } from './job-handlers';

export interface WorkerConfig {
  apiBaseUrl: string;
  name: string;
  concurrency: number;
  pollIntervalMs: number;
  heartbeatIntervalMs: number;
  queueIds?: string[];
}

export class Worker {
  private readonly api: ApiClient;
  private readonly config: WorkerConfig;
  private workerId: string | null = null;
  private activeJobs = 0;
  private running = false;
  private draining = false;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(config: WorkerConfig) {
    this.config = config;
    this.api = new ApiClient(config.apiBaseUrl);
  }

  async start(): Promise<void> {
    const hostname = os.hostname();
    const worker = await this.api.registerWorker(
      this.config.name,
      hostname,
      this.config.concurrency,
    );
    this.workerId = worker.id;
    this.running = true;

    console.log(`Worker registered: ${this.workerId} (${this.config.name})`);

    this.heartbeatTimer = setInterval(
      () => this.sendHeartbeat(),
      this.config.heartbeatIntervalMs,
    );

    this.schedulePoll();
    this.setupGracefulShutdown();
  }

  private schedulePoll(): void {
    if (!this.running) return;

    this.pollTimer = setTimeout(async () => {
      await this.poll();
      this.schedulePoll();
    }, this.config.pollIntervalMs);
  }

  private async poll(): Promise<void> {
    if (!this.workerId || this.draining) return;

    while (this.activeJobs < this.config.concurrency && this.running) {
      try {
        const claim = await this.api.claimJob(this.workerId, this.config.queueIds);
        if (!claim) break;

        this.activeJobs++;
        this.executeJob(claim).finally(() => {
          this.activeJobs--;
        });
      } catch (err) {
        console.error('Poll error:', (err as Error).message);
        break;
      }
    }
  }

  private async executeJob(claim: ClaimResult): Promise<void> {
    const { job, executionId } = claim;
    if (!this.workerId) return;

    try {
      console.log(`Executing job ${job.id} (${job.name}), attempt ${job.retryCount + 1}`);

      await this.api.startExecution(executionId, this.workerId);

      const handler = getHandler(job.name);
      const result = await handler(job.payload as Record<string, unknown>);

      await this.api.completeExecution(executionId, this.workerId, result);
      console.log(`Job ${job.id} completed successfully`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Job ${job.id} failed: ${message}`);

      try {
        await this.api.failExecution(executionId, this.workerId, message);
      } catch (failErr) {
        console.error('Failed to report job failure:', (failErr as Error).message);
      }
    }
  }

  private async sendHeartbeat(): Promise<void> {
    if (!this.workerId) return;

    try {
      const memUsage = process.memoryUsage();
      await this.api.sendHeartbeat(this.workerId, {
        cpuUsage: os.loadavg()[0],
        memoryUsage: memUsage.heapUsed / memUsage.heapTotal,
        activeJobs: this.activeJobs,
      });
    } catch (err) {
      console.error('Heartbeat failed:', (err as Error).message);
    }
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      console.log(`\nReceived ${signal}, initiating graceful shutdown...`);
      this.draining = true;
      this.running = false;

      if (this.pollTimer) clearTimeout(this.pollTimer);
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);

      if (this.workerId) {
        try {
          await this.api.drainWorker(this.workerId);
        } catch {
          /* ignore */
        }
      }

      const waitForJobs = (): Promise<void> =>
        new Promise((resolve) => {
          const check = () => {
            if (this.activeJobs === 0) {
              resolve();
            } else {
              console.log(`Waiting for ${this.activeJobs} active jobs to finish...`);
              setTimeout(check, 1000);
            }
          };
          check();
        });

      await waitForJobs();

      if (this.workerId) {
        try {
          await this.api.setOffline(this.workerId);
        } catch {
          /* ignore */
        }
      }

      console.log('Worker shut down gracefully');
      process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  }
}
