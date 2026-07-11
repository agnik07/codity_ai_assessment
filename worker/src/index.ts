import 'dotenv/config';
import { Worker } from './worker';

const config = {
  apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:3000',
  name: process.env.WORKER_NAME || `worker-${process.pid}`,
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '3', 10),
  pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS || '2000', 10),
  heartbeatIntervalMs: parseInt(process.env.HEARTBEAT_INTERVAL_MS || '10000', 10),
  queueIds: process.env.QUEUE_IDS?.split(',').filter(Boolean),
};

const worker = new Worker(config);

worker.start().catch((err) => {
  console.error('Failed to start worker:', err);
  process.exit(1);
});
