# API Documentation

Base URL: `http://localhost:3000` (development) or `/api` (via frontend proxy)

Interactive Swagger docs: `http://localhost:3000/api/docs`

All protected endpoints require `Authorization: Bearer <jwt_token>` header.

## Authentication

### POST /auth/register

Register a new user and organization.

```json
{
  "email": "admin@example.com",
  "password": "password123",
  "firstName": "Jane",
  "lastName": "Doe",
  "organizationName": "Acme Corp"
}
```

**Response:** `{ accessToken, user }`

### POST /auth/login

```json
{
  "email": "admin@example.com",
  "password": "password123"
}
```

**Response:** `{ accessToken, user }`

## Users

### GET /users/me

Returns the authenticated user's profile.

## Organizations

### GET /organizations/me

Returns the current user's organization.

## Projects

### GET /projects

List projects (paginated). Query: `page`, `limit`.

### POST /projects

Create a project. Requires `ADMIN` or `MANAGER` role.

```json
{
  "name": "My Project",
  "description": "Optional description"
}
```

### GET /projects/:id

Get project by ID.

## Queues

### GET /queues

List queues. Query: `page`, `limit`, `projectId`, `paused`.

### POST /queues

Create a queue. Requires `ADMIN` or `MANAGER` role.

```json
{
  "name": "default",
  "projectId": "<uuid>",
  "priority": 0,
  "concurrencyLimit": 5,
  "retryPolicyId": "<uuid>"
}
```

### GET /queues/:id

Get queue details with job counts.

### PATCH /queues/:id

Update queue configuration.

### POST /queues/:id/pause

Pause job processing for the queue.

### POST /queues/:id/resume

Resume job processing.

### GET /queues/:id/statistics

Queue status breakdown, average duration, DLQ count.

## Jobs

### GET /jobs

List jobs. Query: `page`, `limit`, `queueId`, `status`, `type`, `batchId`.

### POST /jobs

Create a job. Requires `ADMIN` or `MANAGER` role.

**Immediate job:**
```json
{
  "queueId": "<uuid>",
  "name": "test.success",
  "type": "IMMEDIATE",
  "payload": { "message": "Hello" }
}
```

**Delayed job:**
```json
{
  "queueId": "<uuid>",
  "name": "test.success",
  "type": "DELAYED",
  "payload": {},
  "delayMs": 5000
}
```

**Scheduled job:**
```json
{
  "queueId": "<uuid>",
  "name": "test.success",
  "type": "SCHEDULED",
  "payload": {},
  "scheduledAt": "2026-07-10T15:00:00.000Z"
}
```

**Recurring job:**
```json
{
  "queueId": "<uuid>",
  "name": "test.success",
  "type": "RECURRING",
  "payload": {},
  "cronExpression": "*/5 * * * *"
}
```

### POST /jobs/batch

Create multiple batch jobs with a shared `batchId`.

```json
{
  "queueId": "<uuid>",
  "jobs": [
    { "name": "test.success", "type": "IMMEDIATE", "payload": {} },
    { "name": "email.send", "type": "IMMEDIATE", "payload": { "to": "a@b.com" } }
  ]
}
```

### GET /jobs/:id

Get job with executions, logs, scheduled info, and DLQ entry.

### POST /jobs/:id/retry

Re-queue a failed or dead-letter job.

### POST /jobs/:id/cancel

Cancel a queued or scheduled job.

## Execution (Worker Internal API)

### POST /execution/claim

Atomically claim the next available job using `SELECT FOR UPDATE SKIP LOCKED`.

```json
{
  "workerId": "<uuid>",
  "queueIds": ["<uuid>"]
}
```

Returns `null` if no jobs available.

### POST /execution/:executionId/start

Mark execution as running.

### POST /execution/:executionId/complete

```json
{
  "workerId": "<uuid>",
  "result": { "status": "ok" }
}
```

### POST /execution/:executionId/fail

```json
{
  "workerId": "<uuid>",
  "errorMessage": "Connection timeout"
}
```

## Workers

### POST /workers/register

Register a worker (no auth required).

```json
{
  "name": "worker-1",
  "hostname": "host-1",
  "concurrency": 3
}
```

### POST /workers/:id/heartbeat

```json
{
  "cpuUsage": 0.5,
  "memoryUsage": 0.3,
  "activeJobs": 2
}
```

### POST /workers/:id/drain

Mark worker as draining (graceful shutdown).

### POST /workers/:id/offline

Mark worker as offline.

### GET /workers

List workers (authenticated).

### GET /workers/:id

Get worker with recent heartbeats.

## Logs

### GET /logs/recent

Recent job logs for the organization (paginated).

### GET /logs/jobs/:jobId

Logs for a specific job.

### GET /logs/dead-letter

Dead letter queue entries. Query: `queueId`.

## Analytics

### GET /analytics/overview

System metrics: total/running/completed/failed jobs, DLQ count, active workers, success rate.

### GET /analytics/throughput

Hourly completed/failed counts. Query: `hours` (default 24).

### GET /analytics/queue-health

Per-queue job counts and status breakdown.

## WebSocket Events

Connect to `ws://localhost:3000/events` (Socket.IO namespace).

Events broadcast via Redis pub/sub:

| Event | Description |
|-------|-------------|
| `job:created` | New job enqueued |
| `job:claimed` | Worker claimed a job |
| `job:running` | Execution started |
| `job:completed` | Job finished successfully |
| `job:failed` | Job failed (may retry) |
| `job:retried` | Manual retry triggered |
| `worker:registered` | New worker online |
| `scheduler:promoted` | Scheduled jobs promoted to QUEUED |

## Error Responses

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "errors": ["delayMs is required for DELAYED jobs"]
}
```

## Roles

| Role | Permissions |
|------|-------------|
| ADMIN | Full access |
| MANAGER | Create jobs, queues, projects; retry/cancel |
| VIEWER | Read-only access |

## Pagination

Paginated responses:

```json
{
  "data": [...],
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 20,
    "totalPages": 5
  }
}
```
