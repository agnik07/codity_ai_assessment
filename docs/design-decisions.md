# Design Decisions

## 1. Monorepo Structure

**Decision:** Single repository with `backend/`, `worker/`, `frontend/`, and `docs/` directories.

**Rationale:** Keeps related services versioned together, simplifies local development with shared docker-compose, and allows the frontend (built later) to share types and conventions.

**Trade-off:** Larger repo size vs. independent deployment pipelines per service.

---

## 2. MySQL Row Locking over Optimistic Concurrency

**Decision:** Use `SELECT ... FOR UPDATE SKIP LOCKED` for atomic job claiming.

**Rationale:** Pessimistic locking with SKIP LOCKED is the industry standard for job queue implementations (used by Sidekiq, Celery with DB backend). It guarantees exactly-once claiming without retry loops.

**Alternative considered:** Optimistic locking with version column — simpler but causes contention retries under high load.

---

## 3. Redis for Locks + Cache, MySQL for State

**Decision:** Redis handles distributed locks, heartbeat cache, and pub/sub events. MySQL is the source of truth for all job state.

**Rationale:** Separates ephemeral coordination (locks, cache) from durable state (jobs, executions). If Redis fails, the system degrades gracefully — locks fall back to DB-only claiming, heartbeats read from DB.

**Trade-off:** Two infrastructure dependencies vs. simpler single-store architecture.

---

## 4. Worker as Separate Service (HTTP API)

**Decision:** Workers communicate with the backend via REST APIs rather than direct database access.

**Rationale:**
- Enforces business logic in one place (execution service)
- Workers can run in different networks/containers without DB credentials
- Easier to add worker authentication later

**Alternative considered:** Direct Prisma access in workers — lower latency but duplicates claim logic and requires DB credentials on every worker node.

---

## 5. Retry Policies at Queue Level

**Decision:** RetryPolicy is attached to Queue, not individual Job.

**Rationale:** Consistent retry behavior per queue simplifies configuration. Individual jobs can override `maxRetries` but inherit the strategy from their queue's policy.

**Trade-off:** Less per-job granularity vs. simpler management.

---

## 7. Job Name as Handler Key

**Decision:** Workers route jobs to handlers based on the `name` field (e.g., `email.send`, `report.generate`).

**Rationale:** Simple, extensible pattern similar to Sidekiq job classes. New handlers are registered without schema changes.

---

## 8. JWT with Organization Scoping

**Decision:** JWT payload includes `organizationId`; all queries filter by organization.

**Rationale:** Multi-tenant isolation at the query level. No cross-organization data leakage.

**Trade-off:** Token size slightly larger; organization changes require re-login.

---

## 9. Scheduler as Backend Cron Jobs

**Decision:** NestJS `@Cron` decorators in the backend handle scheduled job promotion and stale job cleanup.

**Rationale:** Leverages existing backend process; no separate scheduler service needed for MVP. Redis locks prevent duplicate execution across backend instances.

**Alternative considered:** Dedicated scheduler service — better for scale but adds operational complexity.

---

## 10. Dead Letter Queue as Separate Table

**Decision:** Failed jobs that exceed retries are copied to `dead_letter_queue` with preserved payload.

**Rationale:** Keeps the jobs table performant (no accumulation of terminal failures). DLQ entries are immutable audit records. Original job status is set to DEAD_LETTER for traceability.

---

## 11. Idempotency Keys

**Decision:** Optional `idempotencyKey` on job creation prevents duplicate submissions.

**Rationale:** Critical for API clients that may retry on network failure. Unique constraint at DB level guarantees safety.

---

## 12. Graceful Worker Shutdown

**Decision:** Workers handle SIGTERM/SIGINT by draining active jobs before going offline.

**Rationale:** Prevents job interruption during deployments. Kubernetes/Docker sends SIGTERM before SIGKILL — workers finish in-flight work within the grace period.

---

## 13. Prisma over Raw SQL (with exceptions)

**Decision:** Prisma for all CRUD; raw SQL only for the claim query requiring `FOR UPDATE SKIP LOCKED`.

**Rationale:** Prisma provides type safety and migration management. The claim query is the one hot path where Prisma's query builder cannot express SKIP LOCKED cleanly.

---

## 14. Test Strategy

**Decision:** Unit tests with mocked dependencies for auth, jobs, queues, retry logic, execution claiming, and worker handlers.

**Rationale:** Fast, deterministic tests without requiring running infrastructure. Integration tests can be added with testcontainers for CI.

**Coverage targets:** Authentication flows, job creation validation, retry delay calculation, atomic claim logic, worker handler routing.
