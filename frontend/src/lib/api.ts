import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface AuthResponse {
  accessToken: string;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    organizationId: string;
  };
}

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface OverviewMetrics {
  totalJobs: number;
  runningJobs: number;
  completedJobs: number;
  failedJobs: number;
  deadLetterJobs: number;
  activeWorkers: number;
  queueCount: number;
  successRate: number;
  avgDurationMs: number | null;
}

export interface Job {
  id: string;
  name: string;
  type: string;
  status: string;
  priority: number;
  retryCount: number;
  failureReason?: string | null;
  createdAt: string;
  completedAt?: string | null;
  queue?: { id: string; name: string };
  worker?: { id: string; name: string } | null;
}

export interface Queue {
  id: string;
  name: string;
  projectId: string;
  priority: number;
  concurrencyLimit: number;
  paused: boolean;
  _count?: { jobs: number };
  retryPolicy?: { name: string; strategy: string; maxRetries: number };
}

export interface Project {
  id: string;
  name: string;
  description?: string | null;
  _count?: { queues: number };
}

export interface Worker {
  id: string;
  name: string;
  hostname: string;
  status: string;
  concurrency: number;
  lastHeartbeatAt?: string | null;
  _count?: { jobs: number; executions: number };
}

export interface JobLog {
  id: string;
  level: string;
  message: string;
  createdAt: string;
}

export interface ThroughputPoint {
  hour: string;
  completed: number;
  failed: number;
}

export interface QueueHealth {
  id: string;
  name: string;
  paused: boolean;
  jobCount: number;
  deadLetterCount: number;
  statusBreakdown: Record<string, number>;
}
