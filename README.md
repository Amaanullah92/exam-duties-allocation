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

6. Open http://localhost:3000/login and sign in with one of the [default logins](#default-logins-development-only).

## Demo day (Docker only)

Everything runs in Docker: no `npm install` and no `.env` are needed. The `-p examduties-demo` project name gives the demo its own database volume, so the reset below can never touch your development data.

1. Make sure ports 5432, 4000 and 3000 are free: stop `npm run dev`, and stop any other Postgres container (for your dev database: `docker compose stop db`).
2. Build and start the database, API and web app. The API applies the migrations when it starts.

   ```bash
   docker compose -p examduties-demo up -d --build
   ```

3. Load the demo data (30 staff, 8 sessions, 49 seats, 11 standby positions). The `seed` service runs only when you call it.

   ```bash
   docker compose -p examduties-demo run --rm seed
   ```

   It ends with `Demo seed complete: { staff: 30, activeStaff: 28, ... seats: 49, standby: 11 }`. If it says the database is not empty, do step 6 first.

4. Open http://localhost:3000/login. Coordinator `coordinator@examduties.local` / `Coordinator@123`, staff `t001@examduties.local` to `t030@examduties.local` / `Staff@123`. Use a second browser (or a private window) for a staff login, so the live toasts can be seen next to the coordinator.
5. Staff shortage (V4), later in the demo:

   ```bash
   docker compose -p examduties-demo run --rm seed npm run db:demo:shortage -w apps/api
   ```

6. To run the demo again from the start, delete the demo data and repeat steps 2 and 3:

   ```bash
   docker compose -p examduties-demo down -v
   ```

When you are finished, `docker compose -p examduties-demo down` stops the demo and keeps its data. Logs: `docker compose -p examduties-demo logs -f api`.

## Database

The schema lives in `apps/api/prisma/schema.prisma` and migrations in `apps/api/prisma/migrations`. Prisma reads its settings from `apps/api/prisma.config.ts` and the database URL from `apps/api/.env`.

| Command                                | What it does                                                              |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `npm run db:generate -w apps/api`      | Generate the Prisma client into `apps/api/src/generated` (gitignored)     |
| `npm run db:migrate -w apps/api`       | Apply migrations in development; after a schema edit, creates a new one   |
| `npm run db:deploy -w apps/api`        | Apply pending migrations only (used by Docker on start)                   |
| `npm run db:seed -w apps/api`          | Load base data (1 coordinator, 5 staff, 4 rooms, 3 sessions)              |
| `npm run db:seed:demo -w apps/api`     | Load the demo dataset into an empty database (see below)                  |
| `npm run db:demo:shortage -w apps/api` | Demo add-on: make most staff unavailable on Day 4 so vacancies appear     |
| `npm run db:seed:perf -w apps/api`     | Load the performance dataset into an empty, separate database (see below) |
| `npm run db:studio -w apps/api`        | Browse the data in Prisma Studio                                          |

The `npx` form also works, for example `npx -w apps/api prisma migrate dev`.

Run `db:generate` again after pulling a schema change. Prisma 7 does not generate the client or seed during `migrate dev`, so run them yourself. `npm run build` and `npm run typecheck` generate the client automatically.

### Default logins (development only)

| Role        | Email                                                                     | Password          |
| ----------- | ------------------------------------------------------------------------- | ----------------- |
| Coordinator | `coordinator@examduties.local`                                            | `Coordinator@123` |
| Staff       | `t001@examduties.local` to `t005@examduties.local` (staff T-001 to T-005) | `Staff@123`       |

To use other values, set `SEED_COORDINATOR_EMAIL`, `SEED_COORDINATOR_PASSWORD` and `SEED_STAFF_PASSWORD` in `apps/api/.env` before the first seed. The seed never changes accounts that already exist.

### Demo and performance data

The demo and performance seeds need an **empty** database. They refuse to run if the database already has users, sessions or roster versions, so they can never overwrite a roster. Build the engine first (`npm run build -w packages/engine`, or `npm run dev`, which does it).

**Demo data** (30 staff, 28 of them active, 10 rooms, 8 exam sessions over 11 to 14 Jan 2027, 49 invigilator seats and 11 standby positions, unavailability given as whole days, one time range and some sessions):

```bash
npx -w apps/api prisma migrate reset     # wipes the database in apps/api/.env and re-applies migrations
npm run db:seed:demo -w apps/api
```

Logins: `coordinator@examduties.local` / `Coordinator@123`, and staff `t001@examduties.local` to `t030@examduties.local` / `Staff@123` (T-029 and T-030 are inactive). As coordinator, open Draft roster and click Generate: every seat is filled.

To show vacancies afterwards, run `npm run db:demo:shortage -w apps/api`. It only adds unavailability on 14 Jan. Then, as coordinator, revise the roster if it is published, and click **Reset and generate**. The vacancies panel lists the open seats and how many staff failed each rule.

**Performance data** (100 staff, 15 rooms, 40 sessions with all 15 rooms each: 600 session rooms, 760 seats, 40 standby positions). Load it into its own database, `exam_duties_perf`, so your normal data stays as it is:

```bash
docker compose exec db createdb -U exam exam_duties_perf
DATABASE_URL=postgresql://exam:exam@localhost:5432/exam_duties_perf npm run db:deploy -w apps/api
DATABASE_URL=postgresql://exam:exam@localhost:5432/exam_duties_perf npm run db:seed:perf -w apps/api
DATABASE_URL=postgresql://exam:exam@localhost:5432/exam_duties_perf npm run dev -w apps/api
```

PowerShell: run `$env:DATABASE_URL = "postgresql://exam:exam@localhost:5432/exam_duties_perf"` once, then the same npm commands without the prefix. Run `Remove-Item Env:DATABASE_URL` when you are done. A `DATABASE_URL` set in the shell takes priority over `apps/api/.env`. Log in as coordinator against that API and click Generate; the API answer includes how many assignments were created.

## Authentication

There are two roles. The **coordinator** (one seeded account) manages everything; **staff** see their own duties. Staff accounts are created by the coordinator when adding a staff member.

### Login flow

1. The login page sends `POST /api/auth/login` with `{ email, password }`.
2. The API checks the password with bcrypt. A wrong password and an unknown email get the same `401 INVALID_CREDENTIALS` response, so the API never reveals which emails exist. A deactivated staff account gets `403 ACCOUNT_INACTIVE`.
3. On success the API returns a JWT (valid for 8 hours) and the user. The token carries `userId`, `role` and `staffId` (`null` for the coordinator).
4. The web app stores the token in the browser and sends it on every request as `Authorization: Bearer <token>`.
5. When the app opens, it calls `GET /api/auth/me` to load the user, then sends coordinators to `/coordinator` and staff to `/staff`. Logging out removes the token.
6. If the API answers `401` (token missing, invalid or expired), the app removes the token and returns to the login page.

The redirects in the web app only decide which screens to show. Real security is in the API: every protected route uses the `requireAuth` and `requireRole` middleware.

| Status | Meaning                                                                           |
| ------ | --------------------------------------------------------------------------------- |
| `401`  | Not logged in: no token, or the token is invalid or expired                       |
| `403`  | Logged in, but the role is not allowed (for example staff on a coordinator route) |

Every error has the same shape: `{ "error": { "code", "message", "details"? } }`.

### Trying the role checks

`GET /api/auth/check/coordinator` and `GET /api/auth/check/staff` are small demo routes that only one role may call.

```bash
# Log in as staff and copy the token from the response
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"t001@examduties.local","password":"Staff@123"}'

curl http://localhost:4000/api/auth/check/coordinator -H "Authorization: Bearer <token>"   # 403
curl http://localhost:4000/api/auth/check/staff -H "Authorization: Bearer <token>"         # 200
```

The seeded logins are listed under [Default logins](#default-logins-development-only).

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
