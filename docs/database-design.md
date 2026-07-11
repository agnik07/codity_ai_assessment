# Database Design

## Overview

The Distributed Job Scheduler uses MySQL 8 with Prisma ORM. The schema is normalized to third normal form (3NF) with clear entity boundaries, foreign key constraints, and strategic indexes for query performance.

## Entity Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ User : has
    Organization ||--o{ Project : owns
    Project ||--o{ Queue : contains
    Queue ||--o{ Job : holds
    Queue }o--o| RetryPolicy : configures
    Job ||--o{ JobExecution : tracks
    Job ||--o{ JobLog : logs
    Job ||--o| ScheduledJob : schedules
    Job ||--o| DeadLetterQueue : dead_letters
    Worker ||--o{ Job : claims
    Worker ||--o{ JobExecution : runs
    Worker ||--o{ WorkerHeartbeat : heartbeats
    Queue ||--o{ DeadLetterQueue : receives
```

## Tables

### organizations
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PRIMARY KEY |
| name | VARCHAR(255) | NOT NULL |
| slug | VARCHAR(100) | UNIQUE, NOT NULL |
| created_at | DATETIME | DEFAULT NOW() |
| updated_at | DATETIME | AUTO UPDATE |

### users
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PRIMARY KEY |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| password_hash | VARCHAR(255) | NOT NULL |
| first_name | VARCHAR(100) | NOT NULL |
| last_name | VARCHAR(100) | NOT NULL |
| role | ENUM(ADMIN, MANAGER, VIEWER) | DEFAULT VIEWER |
| organization_id | UUID | FK → organizations(id) ON DELETE CASCADE |
| created_at | DATETIME | DEFAULT NOW() |
| updated_at | DATETIME | AUTO UPDATE |

**Index:** `organization_id`

### projects
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PRIMARY KEY |
| name | VARCHAR(255) | NOT NULL |
| description | TEXT | NULLABLE |
| organization_id | UUID | FK → organizations(id) ON DELETE CASCADE |

**Index:** `organization_id`

### retry_policies
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PRIMARY KEY |
| name | VARCHAR(255) | NOT NULL |
| strategy | ENUM(FIXED, LINEAR, EXPONENTIAL) | DEFAULT FIXED |
| base_delay_ms | INT | DEFAULT 1000 |
| max_delay_ms | INT | DEFAULT 60000 |
| max_retries | INT | DEFAULT 3 |
| multiplier | FLOAT | DEFAULT 2.0 |

### queues
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PRIMARY KEY |
| name | VARCHAR(255) | NOT NULL |
| project_id | UUID | FK → projects(id) ON DELETE CASCADE |
| priority | INT | DEFAULT 0 |
| concurrency_limit | INT | DEFAULT 5 |
| paused | BOOLEAN | DEFAULT false |
| retry_policy_id | UUID | FK → retry_policies(id) ON DELETE SET NULL |

**Unique:** `(project_id, name)`
**Indexes:** `project_id`, `(paused, priority)`

### jobs
| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PRIMARY KEY |
| queue_id | UUID | FK → queues(id) ON DELETE CASCADE |
| type | ENUM(IMMEDIATE, DELAYED, SCHEDULED, RECURRING, BATCH) | |
| status | ENUM(QUEUED, SCHEDULED, CLAIMED, RUNNING, COMPLETED, FAILED, DEAD_LETTER) | |
| name | VARCHAR(255) | NOT NULL |
| payload | JSON | NOT NULL |
| priority | INT | DEFAULT 0 |
| scheduled_at | DATETIME | NULLABLE |
| delay_ms | INT | NULLABLE |
| cron_expression | VARCHAR(100) | NULLABLE |
| batch_id | UUID | NULLABLE |
| retry_count | INT | DEFAULT 0 |
| max_retries | INT | DEFAULT 3 |
| failure_reason | TEXT | NULLABLE |
| worker_id | UUID | FK → workers(id) ON DELETE SET NULL |
| idempotency_key | VARCHAR(255) | UNIQUE, NULLABLE |

**Indexes:**
- `(queue_id, status, priority, created_at)` — job polling
- `(status, scheduled_at)` — scheduler promotion
- `batch_id`, `worker_id`

### job_executions
Tracks every execution attempt with timing and result data.

**Indexes:** `job_id`, `worker_id`, `status`

### workers
Worker registry with status tracking (ONLINE, OFFLINE, DRAINING).

### worker_heartbeats
Time-series heartbeat data for monitoring.

**Index:** `(worker_id, timestamp)`

### job_logs
Structured execution logs per job.

**Index:** `(job_id, created_at)`

### scheduled_jobs
Cron schedule metadata linked 1:1 with recurring jobs.

**Index:** `(is_active, next_run_at)`

### dead_letter_queue
Permanent failure storage with original payload preserved.

**Index:** `(queue_id, moved_at)`

## Job Lifecycle

```
QUEUED → CLAIMED → RUNNING → COMPLETED
   ↑         ↓
SCHEDULED    └──→ FAILED → (retry) → SCHEDULED
                      └──→ DEAD_LETTER (max retries exceeded)
```

## Cascading Rules

| Parent | Child | On Delete |
|--------|-------|-----------|
| Organization | User, Project | CASCADE |
| Project | Queue | CASCADE |
| Queue | Job, DeadLetterQueue | CASCADE |
| Job | JobExecution, JobLog, ScheduledJob, DeadLetterQueue | CASCADE |
| Worker | Job, JobExecution | SET NULL |
| RetryPolicy | Queue | SET NULL |

## Performance Considerations

1. **Job polling** uses `SELECT ... FOR UPDATE SKIP LOCKED` to prevent duplicate claims without blocking.
2. **Composite index** on `(queue_id, status, priority, created_at)` optimizes the claim query.
3. **Scheduler index** on `(status, scheduled_at)` enables efficient promotion of due jobs.
4. **JSON payload** stored in MySQL JSON type for flexible job data without schema changes.
5. **Heartbeat cache** in Redis reduces read load on worker_heartbeats table for live status.
