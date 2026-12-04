# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

HMI for a hotel automated storage and retrieval system (ASRS): event/booking management, pallet storage, AGVs, a scissor lift, a shutter door, schedules, assets, and audit logs. Two independent npm projects, `backend/` (Express 5 + PostgreSQL + MQTT) and `frontend/` (React 19 + Vite). There is no root `package.json`, so run commands from inside each folder.

## Commands

Infrastructure (repo root). Copy `.env.example` to `.env` first. Both the backend and the migrate scripts read the **root** `.env`, not `backend/.env`.

```powershell
docker compose up -d          # PostgreSQL 16 on 127.0.0.1:5432
```

Backend (`cd backend`):

```powershell
npm run dev                   # tsx watch src/server.ts
npm run build                 # tsc -> dist/
npm start                     # node dist/server.js
npm test                      # node:test via tsx, explicit file list
npx tsx --test src/modules/process/process.rules.test.ts                         # single file
npx tsx --test --test-name-pattern="lock owner" src/modules/storage/storage.locking.test.ts  # single test
npm run migrate:up            # node-pg-migrate, migrations in src/db/migrations
npm run migrate:down
npm run seed:logs
npm run seed:events-storage
npm run mock:asrs             # mock Mao Yuan ASRS on 127.0.0.1:18080 (scripts/mock-asrs.ts)
npm run mock:m4               # mock SEER M4 (status, clear-alarm, soft E-stop, execute, falcon-orders) on 127.0.0.1:18090 (scripts/mock-m4.ts)
```

Connection checks: `docs/postman/` has a Postman collection (33 requests with pass/fail tests), a Local-Test environment matching the mocks, a Site environment template, and the PDF guide. Run it headless with `npx newman run docs/postman/HMI-ASRS-V2.postman_collection.json -e docs/postman/HMI-ASRS-V2-Local-Test.postman_environment.json` (backend needs `ASRS_BASE_URL=http://127.0.0.1:18080` and `ROBOT_API_KEYS=local-test-robot-key-0001`). Folders 6 and 7 move equipment, so never run the whole collection against the site.

`npm test` runs a hard-coded list of files and globs in `package.json`. A new test file is not picked up unless you add it there. `storage.locking.test.ts` and `storage.contents.test.ts` are currently not in the list. Tests cover pure `*.rules.ts` and `*.schema.ts` functions and don't need a database.

Frontend (`cd frontend`):

```powershell
npm run dev                   # Vite dev server
npm run build                 # tsc -b && vite build (type check is part of the build)
npm run lint                  # oxlint (.oxlintrc.json)
```

## Backend architecture

`src/server.ts` starts every background process and then calls `app.listen`. `src/app.ts` mounts `src/routes/index.ts` under `/api`, with one prefix per module (`/events`, `/storage`, `/admin`, `/process`, `/logs`, `/scissor-lift`, `/agv`, `/assets`, `/schedule`).

**Module layout** (`src/modules/<name>/`). Each layer has one job:
- `*.routes.ts` / `*.controller.ts`: HTTP wiring. Some modules inline handlers in the routes file. Express 5 forwards rejected async handlers to the error handler, so plain `async` handlers work without try/catch.
- `*.schema.ts`: parses and validates request input, throwing `HttpError(400, …)`.
- `*.rules.ts`: pure domain rules (state-machine checks, permission checks) that throw `HttpError` with 403/409. Unit tests target these files.
- `*.service.ts`: thin orchestration.
- `*.repository.ts`: all SQL. State-changing operations are `…Transaction` functions that run `pool.connect()` → `BEGIN` → `SELECT … FOR UPDATE` → validate with rules → update → `log(entry, client)` → `COMMIT`/`ROLLBACK`. Audit log rows are written in the same transaction as the change they describe.
- `*.monitor.ts` / `*.mqtt.ts`: background workers (below).

**Errors.** Throw `HttpError(status, message)` from `src/shared/errors.ts`. `middleware/errorHandler.ts` returns `{ error: { message } }` for an `HttpError`. Any other error is written to the `logs` table and returned as a generic 500.

**Logging.** `src/shared/logger.ts` `log()` inserts into the `logs` table with a fixed set of levels and categories (`audit | process | device | ingestion | system`). Pass a `PoolClient` when inside a transaction. A daily job in `logs.service.ts` deletes rows older than the retention setting.

**Actor.** There is no authentication. Routes pass a hard-coded `"operator"` (or an `actor` from the request body) as the actor for audit logs.

**Background workers started in `server.ts`:**
- Heartbeat monitors for the scissor lift, AGVs, and ASRS. Each polls the DB on an interval with a re-entrancy guard and toggles heartbeat-alert flags. Lift and AGV heartbeats arrive over HTTP (`POST /api/scissor-lift/heartbeat`, `POST /api/agv/heartbeat`). The ASRS heartbeat arrives over MQTT.
- MQTT subscribers: `assets.mqtt.ts` (`ASSETS_MQTT_TOPIC`, default `asrs/assets/readings`), `storage/asrs.mqtt.ts` (`asrs/devices/asrs/heartbeat`), and `shared/device-alarms.mqtt.ts` (`asrs/devices/+/alarms`, devices `agv-1`, `agv-2`, `scissor-lift`, `asrs`). All of them share `ASSETS_MQTT_URL` / `ASSETS_MQTT_USERNAME` / `ASSETS_MQTT_PASSWORD` and are silently disabled when `ASSETS_MQTT_URL` is unset. Subscribers reject retained and oversized messages, log rejections, and report connection and subscription health through `shared/mqtt-monitor.ts`.
- Schedule executor (`schedule.monitor.ts`, every 5 s). Runs **only if `SCHEDULE_EXECUTOR_ENABLED=true`**. It claims due rows with `FOR UPDATE SKIP LOCKED` and dispatches AGVs or runs maintenance.
- Event CSV ingestion (`events.ingestion.ts`). Scans `EVENT_CSV_INBOX` (default `<repo>/data/event-inbox`) every 5 minutes and only picks up files that have been unchanged for 60 s. Files are deduplicated by SHA-256 hash and moved to `processed/` or `failed/` afterwards. Latest run: `GET /api/events/ingestion/status`.
- M4 status poller (`m4/m4.monitor.ts`, every `M4_POLL_MS`, default 2 s). Starts only when `M4_BASE_URL`, `M4_APP_ID`, `M4_APP_KEY` and a scene are set. Each robot M4 reports online is recorded as that AGV's heartbeat (battery, charging, point, alarms) through `recordHeartbeat` in `robot.repository.ts`.
- Daily event auto-unassignment and daily log retention cleanup.

`config/env.ts` only exposes `PORT` and `DATABASE_URL`. Every other variable is read straight from `process.env` in the module that uses it. `ASSETS_MQTT_*` and `SCHEDULE_EXECUTOR_ENABLED` are missing from `.env.example`.

**ASRS interface** (`modules/asrs-interface`). The only code that talks to the real equipment: an HTTP client for the Mao Yuan interface (`POST {ASRS_BASE_URL}/InterfaceLogic/WCSInterface/<Name>`, `InterId` UUID, 8 s timeout, `ResultCode` 0 = accepted, non-zero = refused). The service allows one lift and one shutter command in flight at a time, caches status reads for 0.5 s, and implements ClearError → ResumeTask. Operator routes are at `/api/devices`. Without `ASRS_BASE_URL` every call answers 503. The older `scissor-lift` module is still the interns' simulation.

**M4 interface** (`modules/m4`, details in `docs/ROBOT_API.md` "HMI → SEER M4"). SEER decided the HMI polls M4 for robot status; the robots do not push heartbeats or events. HTTP client for the SEER M4 fleet server with `xyy-app-id`/`xyy-app-key` headers on every call; M4 `400 {code, message}` becomes 409, `401` becomes 502. `M4_ROBOTS` maps `agv-1`/`agv-2` to M4 robot names. Operator routes are at `/api/m4` (live robot status, clear alarm, soft emergency stop, Falcon tasks via SEER's custom `/api/execute` and `/api/falcon-orders`). M4 runs on the HMI PC, so the Docker release must use `http://host.docker.internal:5800`, not 127.0.0.1.

**Developer panel backend.** `shared/request-journal.ts` keeps the last 500 incoming requests (mounted before `express.json()`; `/api/dev/*` itself is skipped) and the last 500 outgoing calls per target (ASRS via `callAsrs`, M4 via `callM4`, kept separately so M4 polling cannot push ASRS calls out), in memory, without header values. `modules/dev` serves them at `/api/dev` (`status`, `requests`, `outgoing?target=asrs|m4`, `clear`, and `asrs-check` / `m4-check`, which only read).

**Release.** `build-release.bat` builds `frontend/` (nginx) and `backend/` (`Dockerfile` + `docker-entrypoint.sh`, which runs migrations from `dist/db/migrations` and then starts the server) and saves them with postgres into one .tar. `docker-compose.deploy.yml` is the client compose. nginx serves the screen and all of `/api` on `127.0.0.1:8080`, and **only** `/api/robot/v1` and `/health` on port 8090 (`ROBOT_API_BIND`/`ROBOT_API_PORT`), because the operator and dev routes have no auth. `release-assets/prepare-env.ps1` carries `.env` over from the previous `hmi-asrs-v2-*` sibling folder, appends new keys from `.env.example`, and fills in the `replace-me-before-first-run`/`generate-on-first-run` placeholders. `.bat` files must keep CRLF line endings (`.gitattributes`).

**Robot API** (`modules/robot`, contract in `docs/ROBOT_API.md`). Fleet-facing routes at `/api/robot/v1`, guarded by `ROBOT_API_KEYS` (none set = 503). Lift/shutter commands go through the ASRS interface; the M4 task script calls them. SEER will not call `/heartbeat` or `/events` (status comes from the M4 poller); they stay for testing. Commands and events are idempotent by `messageId` via the `robot_messages` table (`runOnce`): accepted/refused replies are stored and replayed; ASRS transport errors are not stored, and a retry reuses the same derived `InterId`. Don't hold `agv_state` row locks across ASRS calls; heartbeats must still get through.

**Process workflow** (`modules/process`). A run has a mode: `retrieve_to_venue`, `retrieve_with_robot`, or `store_back`. Each mode has a fixed step sequence defined in `process.rules.ts`, for example `profile_requested → agv_dispatched → lift_up → shutter_open → asrs_retrieve → venue_delivery`. A partial unique index allows only one run in `running`/`error` at a time. Button availability (continue, stop, resume, report error) comes from `processButtons(status)`.

**Database.** Raw `pg` queries, no ORM. Migrations are TypeScript files named `<unix-ms-timestamp>_<name>.ts` that export `up`/`down(pgm: MigrationBuilder)`. Status-like columns are constrained with `CHECK` constraints. When you add a status value, update the migration constraint and the TS union in `*.types.ts` together.

**ESM.** The backend is `"type": "module"` with `NodeNext` resolution, so relative imports must include the `.js` extension, even from `.ts` files.

## Frontend architecture

A single-page app. `App.tsx` holds the shell (header, clock, day/night theme toggle, section navigation, and a `systemScreen` switch between dashboard, admin, and logs) and renders one `components/*View.tsx` per section. Most views still run on **local mock data and state** and are not wired to the backend API. `vite.config.ts` proxies `/api` and `/health` to `localhost:3000`; the release does the same through nginx. `src/config/availability.ts` gates release builds: `ACTIONS_AVAILABLE` (buttons disabled via the `unavailable` spread), `SHOW_DEMO_STATUS` ("Not connected" instead of fake statuses), and `SHOW_DEMO_DATA` (sample lists start empty). All three are on in `npm run dev` and off in a build unless `VITE_ACTIONS_AVAILABLE=true`. In release builds `LogsView` reads the real `/api/logs`. `components/DevPanel.tsx` is the floating DEV button. It reads `/api/dev/*`, `/api/logs` and `/api/agv/robot-events`, and hides itself when the backend answers 404 (`DEV_PANEL_ENABLED=false`).

The React Compiler is enabled through `@rolldown/plugin-babel` + `reactCompilerPreset()` in `vite.config.ts`, so manual `useMemo`/`useCallback` is usually unnecessary. TypeScript runs with `verbatimModuleSyntax` and `erasableSyntaxOnly`, so use `import type` for types and avoid `enum`s and parameter properties in frontend code. Icons come from `lucide-react`.
