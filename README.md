# Exam Duties Allocation System

A web app that assigns invigilators to an existing exam schedule. It keeps vacancies visible, validates every replacement, publishes immutable roster versions and notifies staff in real time.

SEN-311 Software Construction, Bahria University Karachi, BSE-5B, Fall 2026.

## Stack

| Part              | Technology                                               |
| ----------------- | -------------------------------------------------------- |
| `apps/web`        | Next.js (App Router, TypeScript), Tailwind CSS           |
| `apps/api`        | Express (TypeScript), Socket.IO, Prisma, PostgreSQL, zod |
| `packages/engine` | Pure TypeScript allocation and validation rules          |
| Tests             | Jest (ts-jest), Supertest                                |
| Infra             | Docker, docker compose, GitHub Actions                   |

The repo is an npm workspaces monorepo.

## Repository layout

```
apps/
  api/            Express API (src/core shared code, src/modules/<module> features)
  web/            Next.js frontend (app/(auth), app/coordinator, app/staff, components/ui)
packages/
  engine/         Allocation and eligibility rules, no I/O
docker-compose.yml
```

## Prerequisites

- Node.js 22 or newer (npm 10+)
- Docker Desktop (or Docker Engine with the compose plugin)
- Git

## Setup

1. Clone the repository.

   ```bash
   git clone <repo-url>
   cd <repo-folder>
   ```

2. Create the environment files from the examples, then change `JWT_SECRET`.

   ```bash
   cp .env.example .env
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```

   | File            | Used by                                                           |
   | --------------- | ----------------------------------------------------------------- |
   | `.env`          | docker compose (database credentials, JWT secret, public API URL) |
   | `apps/api/.env` | API and Prisma when running locally                               |
   | `apps/web/.env` | Next.js when running locally                                      |

3. Install dependencies.

   ```bash
   npm install
   ```

4. Start the app, using either option.

   **Option A: everything in Docker**

   ```bash
   docker compose up --build
   ```

   **Option B: database in Docker, API and web locally (best for development)**

   ```bash
   docker compose up -d db
   npm run dev
   ```

   `npm run dev` builds the engine, then runs the API and web dev servers side by side. To run them separately, use `npm run dev -w apps/api` and `npm run dev -w apps/web`.

   - Web: http://localhost:3000
   - API: http://localhost:4000 (health check at `/api/health`)
   - Postgres: `localhost:5432`

5. Create the database tables and load the base data (with the database running).

   ```bash
   npm run db:generate -w apps/api   # build the Prisma client
   npm run db:migrate -w apps/api    # apply migrations (prisma migrate dev)
   npm run db:seed -w apps/api       # load base data, safe to run again
   ```

   With Option A the API container applies migrations itself on start (`prisma migrate deploy`), so only the seed is needed. Run it from your machine, because the database port is published on `localhost:5432`.

Data is kept in the `pgdata` Docker volume across restarts. `docker compose down -v` deletes it.

## Database

The schema lives in `apps/api/prisma/schema.prisma` and migrations in `apps/api/prisma/migrations`. Prisma reads its settings from `apps/api/prisma.config.ts` and the database URL from `apps/api/.env`.

| Command                           | What it does                                                            |
| --------------------------------- | ----------------------------------------------------------------------- |
| `npm run db:generate -w apps/api` | Generate the Prisma client into `apps/api/src/generated` (gitignored)   |
| `npm run db:migrate -w apps/api`  | Apply migrations in development; after a schema edit, creates a new one |
| `npm run db:deploy -w apps/api`   | Apply pending migrations only (used by Docker on start)                 |
| `npm run db:seed -w apps/api`     | Load base data (1 coordinator, 5 staff, 4 rooms, 3 sessions)            |
| `npm run db:studio -w apps/api`   | Browse the data in Prisma Studio                                        |

The `npx` form also works, for example `npx -w apps/api prisma migrate dev`.

Run `db:generate` again after pulling a schema change. Prisma 7 does not generate the client or seed during `migrate dev`, so run them yourself. `npm run build` and `npm run typecheck` generate the client automatically.

### Default logins (development only)

| Role        | Email                                                                     | Password          |
| ----------- | ------------------------------------------------------------------------- | ----------------- |
| Coordinator | `coordinator@examduties.local`                                            | `Coordinator@123` |
| Staff       | `t001@examduties.local` to `t005@examduties.local` (staff T-001 to T-005) | `Staff@123`       |

To use other values, set `SEED_COORDINATOR_EMAIL`, `SEED_COORDINATOR_PASSWORD` and `SEED_STAFF_PASSWORD` in `apps/api/.env` before the first seed. The seed never changes accounts that already exist.

## Scripts

| Command                       | What it does                                             |
| ----------------------------- | -------------------------------------------------------- |
| `npm run dev`                 | Build the engine, then run the API and web in watch mode |
| `npm run build`               | Build engine, API and web                                |
| `npm run lint`                | ESLint across all workspaces                             |
| `npm run typecheck`           | TypeScript checks for all workspaces                     |
| `npm test`                    | All tests                                                |
| `npm test -w packages/engine` | Engine tests only                                        |
| `npm run format`              | Format with Prettier                                     |

## Line endings

`.gitattributes` stores every text file with LF line endings, and `.editorconfig` tells editors to write LF. Windows users do not need to change any Git settings. If an older clone shows every file as changed, run `git add --renormalize .` once.

## Contributing

- Work is split by feature module. See [CONTRIBUTIONS.md](CONTRIBUTIONS.md).
- Create one branch per task, prefixed with the module, for example `allocation/overlap-check` or `masterdata/staff-crud`.
- Write commit messages in the imperative, for example "Add per-day duty limit check".
- Open a pull request to `main`. Do not push to `main` directly.
- Run `npm run lint && npm run typecheck && npm test` before opening a pull request.
- Never commit `.env` files.
