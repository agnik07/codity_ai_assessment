# Architecture

## System Overview

The Distributed Job Scheduler is a monorepo with three services:

```
┌─────────────────────────────────────────────────────────┐
│                    Client / Dashboard                    │
│              (React + Vite + WebSockets)                 │
└────────────────────────┬────────────────────────────────┘
                         │ REST + JWT
┌────────────────────────▼────────────────────────────────┐
│                   Backend API (NestJS)                   │
│  ┌─────────┐ ┌────────┐ ┌──────┐ ┌───────────┐          │
│  │  Auth   │ │ Jobs   │ │Queues│ │ Scheduler │          │
│  └─────────┘ └────────┘ └──────┘ └───────────┘          │
│  ┌──────────┐ ┌─────────┐ ┌──────────┐                 │
│  │Execution │ │ Workers │ │Analytics │                 │
│  └──────────┘ └─────────┘ └──────────┘                 │
└────────┬───────────────────────┬────────────────────────┘
         │                       │
    ┌────▼────┐            ┌─────▼─────┐
    │  MySQL  │            │   Redis   │
    │    8    │            │           │
    └────▲────┘            └─────▲─────┘
         │                       │
┌────────┴───────────────────────┴────────────────────────┐
│              Worker Service (Node.js)                     │
│  ┌──────────┐  ┌───────────┐  ┌──────────────────┐    │
│  │  Poller  │  │ Executors │  │ Heartbeat Sender │    │
│  └──────────┘  └───────────┘  └──────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

## Component Responsibilities

### Backend API (Port 3000)

| Module | Responsibility |
|--------|---------------|
| **auth** | JWT registration/login, bcrypt hashing, role-based access |
| **users** | User profile management |
| **projects** | Project CRUD scoped to organization |
| **queues** | Queue configuration, pause/resume, statistics |
| **jobs** | Job creation (immediate, delayed, scheduled, recurring, batch) |
| **execution** | Atomic job claiming, lifecycle transitions, retry/DLQ |
| **workers** | Worker registration, heartbeat ingestion |
| **scheduler** | Cron-based promotion of scheduled/recurring jobs |
| **logs** | Job execution logs, dead letter queue inspection |
| **analytics** | System metrics, throughput, queue health |

### Worker Service

- Registers with the backend on startup
- Polls for available jobs at configurable intervals
- Claims jobs atomically via the execution API
- Executes jobs concurrently up to `concurrency` limit
- Sends periodic heartbeats with CPU/memory/active job metrics
- Handles SIGTERM/SIGINT for graceful shutdown (drain → wait → offline)

### Infrastructure

| Service | Purpose |
|---------|---------|
| **MySQL 8** | Primary data store, transactional job claiming with row locks |
| **Redis** | Distributed locks, worker heartbeat cache, pub/sub events |

## Job Execution Flow

```mermaid
sequenceDiagram
    participant API as Backend API
    participant DB as MySQL
    participant Redis
    participant Worker

    API->>DB: Create job (QUEUED/SCHEDULED)
    API->>Redis: Publish job:created

    Note over API: Scheduler promotes SCHEDULED → QUEUED

    Worker->>API: POST /execution/claim
    API->>Redis: Acquire distributed lock
    API->>DB: SELECT FOR UPDATE SKIP LOCKED
    API->>DB: Update status → CLAIMED
    API->>Redis: Release lock
    API-->>Worker: Job + executionId

    Worker->>API: POST /execution/:id/start
    API->>DB: status → RUNNING

    alt Success
        Worker->>API: POST /execution/:id/complete
        API->>DB: status → COMPLETED
    else Failure
        Worker->>API: POST /execution/:id/fail
        API->>DB: Retry or move to DLQ
    end
```

## Concurrency & Reliability

### Atomic Job Claiming

1. Redis distributed lock prevents thundering herd during claim
2. MySQL `SELECT ... FOR UPDATE SKIP LOCKED` ensures only one worker claims each job
3. Transaction wraps status update + execution record creation

### Retry System

Three strategies configured per queue via RetryPolicy:

| Strategy | Formula |
|----------|---------|
| Fixed | `baseDelayMs` |
| Linear | `baseDelayMs × attempt` |
| Exponential | `baseDelayMs × multiplier^(attempt-1)` |

All capped at `maxDelayMs`. After exceeding `maxRetries`, jobs move to the Dead Letter Queue.

### Graceful Shutdown

1. Worker receives SIGTERM/SIGINT
2. Sets draining flag (stops polling for new jobs)
3. Waits for active jobs to complete
4. Marks worker as OFFLINE in database

## API Documentation

Interactive Swagger docs available at `http://localhost:3000/api/docs` when the backend is running.

## Deployment Topology

For production, recommended layout:

- **Backend**: 2+ instances behind load balancer
- **Workers**: Auto-scaled based on queue depth
- **MySQL**: Primary + read replica
- **Redis**: Sentinel or Cluster mode for HA
