# Distributed Job Scheduler

A production-inspired distributed job scheduling platform built with NestJS, MySQL, Redis, and a separate Node.js worker service.

## Architecture

- **Backend** — NestJS REST API with JWT auth, job management, scheduling, and analytics
- **Worker** — Standalone Node.js service that polls, claims, and executes jobs
- **Frontend** — React dashboard with real-time updates via WebSockets
- **Infrastructure** — MySQL 8 + Redis via Docker Compose

See [docs/architecture.md](docs/architecture.md) for detailed system design.

## Prerequisites

- Node.js 18+
- Docker & Docker Compose
- npm

## Quick Start (Docker — recommended)

Run the full stack (MySQL, Redis, backend, worker, frontend) with one command:

```bash
cd distributed-job-scheduler
docker compose up --build -d
```

Wait for services to become healthy:

```bash
docker compose ps
```

All services should show `Up` (MySQL and Redis should be `healthy`).

### Seed demo data

The backend container runs database migrations and seeds demo data on startup. To re-seed manually:

```bash
docker compose exec backend node dist/prisma/seed.js
```

### Access the app

| Service | URL |
|---------|-----|
| Frontend dashboard | http://localhost:5173 |
| Backend API | http://localhost:3000 |
| Swagger docs | http://localhost:3000/api/docs |

**Demo login:** `admin@demo.com` / `password123`

### Stop the stack

```bash
docker compose down
```

To also remove database volumes:

```bash
docker compose down -v
```

## Local Development

Use this workflow when you want hot-reload during development. You still need MySQL and Redis running — the easiest way is to start only the infrastructure containers:

```bash
docker compose up -d mysql redis
```

> **Note:** MySQL is exposed on host port **3307** (not 3306) to avoid conflicts with a local MySQL installation. If you use the Docker MySQL container locally, set `DATABASE_URL=mysql://scheduler:scheduler@localhost:3307/job_scheduler` in `backend/.env`.

### 1. Backend

```bash
cd backend
cp .env.example .env   # skip if .env already exists
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run start:dev
```

API: http://localhost:3000  
Swagger: http://localhost:3000/api/docs

### 2. Worker

In a new terminal:

```bash
cd worker
cp .env.example .env
npm install
npm run start:dev
```

### 3. Frontend

In a new terminal:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Dashboard: http://localhost:5173

## Test the System

Login with seeded credentials:

```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"password123"}'
```

Create a job (replace `<your-jwt-token>` with the token from the login response):

```bash
TOKEN="<your-jwt-token>"

curl -X POST http://localhost:3000/jobs \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "queueId": "00000000-0000-0000-0000-000000000003",
    "name": "test.success",
    "type": "IMMEDIATE",
    "payload": {"message": "Hello from scheduler"}
  }'
```

The worker picks up and executes the job automatically.

## Project Structure

```
distributed-job-scheduler/
├── backend/           # NestJS API server
│   ├── prisma/        # Database schema & migrations
│   └── src/
├── worker/            # Job execution worker
├── frontend/          # React dashboard (Vite + Tailwind + shadcn/ui)
├── docs/              # Architecture & design docs
└── docker-compose.yml # MySQL + Redis + all services
```

## Running Tests

```bash
# Backend tests
cd backend && npm test

# Worker tests
cd worker && npm test
```

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `mysql://scheduler:scheduler@localhost:3306/job_scheduler` | MySQL connection |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection |
| `JWT_SECRET` | (required) | JWT signing secret |
| `JWT_EXPIRES_IN` | `24h` | Token expiration |
| `PORT` | `3000` | API port |

### Worker (`worker/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `API_BASE_URL` | `http://localhost:3000` | Backend API URL |
| `WORKER_NAME` | `worker-1` | Worker identifier |
| `WORKER_CONCURRENCY` | `3` | Max concurrent jobs |
| `POLL_INTERVAL_MS` | `2000` | Queue poll interval |
| `HEARTBEAT_INTERVAL_MS` | `10000` | Heartbeat frequency |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `/api` | API base URL (proxied in Docker; use `http://localhost:3000` for local dev without proxy) |
| `VITE_WS_URL` | `http://localhost:3000/events` | WebSocket URL for real-time updates |

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `Can't reach database server at mysql:3306` | MySQL container is not running. Run `docker compose ps` and restart with `docker compose up -d mysql`. |
| Port 3306 already in use | Docker MySQL uses host port **3307**. For local dev against Docker MySQL, update `DATABASE_URL` to use port `3307`. |
| Backend/worker restart loop | Ensure MySQL is healthy before backend starts: `docker compose up -d mysql redis`, wait ~30s, then `docker compose up -d backend worker frontend`. |
| No demo user after Docker start | Run the seed command from the project root (see **Seed demo data** above). |

## Job Types

| Type | Description |
|------|-------------|
| `IMMEDIATE` | Enqueued immediately |
| `DELAYED` | Enqueued after `delayMs` |
| `SCHEDULED` | Enqueued at `scheduledAt` datetime |
| `RECURRING` | Repeats on `cronExpression` |
| `BATCH` | Group of jobs with shared `batchId` |

## Built-in Job Handlers (Worker)

| Name | Description |
|------|-------------|
| `default` | Generic handler with configurable delay |
| `test.success` | Always succeeds |
| `test.fail` | Always fails (for retry testing) |
| `email.send` | Simulated email sending |
| `report.generate` | Simulated report generation |

## Documentation

- [Database Design](docs/database-design.md)
- [Architecture](docs/architecture.md)
- [Design Decisions](docs/design-decisions.md)
- [API Documentation](docs/api-documentation.md)

## Seeded Data

After running `npm run prisma:seed` (or the Docker seed command above):

- **User:** admin@demo.com / password123 (ADMIN role)
- **Organization:** Demo Organization
- **Project:** Default Project
- **Queue:** default (with exponential backoff retry policy)

## License

MIT
