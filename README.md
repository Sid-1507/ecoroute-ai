# MileWise

An end-to-end route optimization, fleet operations, analytics, and live driver-monitoring platform for Chennai VIT Zone and Surat Diamond Bourse.

[![CI](https://github.com/Sid-1507/milewise/actions/workflows/ci.yml/badge.svg)](https://github.com/Sid-1507/milewise/actions/workflows/ci.yml)

## Core Features

- **Route Planner:** Google Routes API integration with native encoded-polyline decoding, traffic-aware routing, naive/optimized route comparison, and Chennai VIT Zone / Surat Diamond Bourse datasets.
- **Fleet Management:** Vehicle CRUD with Zod validation and role-based create, update, delete, and status controls.
- **Cost & CO2 Analytics:** Recharts dashboards for 7-, 14-, and 30-day totals, daily trends, and per-hub savings.
- **Real-Time Driver Monitor:** Authenticated `/ws/live` WebSocket fleet simulation with Radar and Map views, speed controls, and automatic timer pause when no clients remain connected.
- **Automated API Tests:** Offline Vitest and Supertest coverage with mocked PostgreSQL queries.
- **Production Packaging:** Multi-stage Docker images, Nginx SPA reverse proxying, Docker Compose full-stack profile, and GitHub Actions CI.

## Architecture

```mermaid
flowchart LR
    Browser[React 19 + Vite client] -->|Vite proxy or Nginx| API[Express REST API]
    Browser <-->|/ws/live WebSocket| Live[In-memory fleet simulator]
    API --> DB[(PostgreSQL / Neon)]
    Browser -->|VITE_GOOGLE_MAPS_API_KEY| Maps[Google Maps JavaScript]
    Browser -->|computeRoutes| Routes[Google Routes API]
```

## Tech Stack

| Area | Technologies |
|---|---|
| Frontend | React 19.2, React Router 7.18, Vite 7.3, Tailwind CSS 4.2, Recharts 3.7, Lucide React 0.575, `@vis.gl/react-google-maps` 1.7 |
| Backend | Node.js 22, Express 5.3, TypeScript 7.1, PostgreSQL `pg` 8.23 |
| Auth & Validation | JSON Web Tokens 9.0, HttpOnly cookies, bcryptjs 3.0, Zod 4.6, cookie-parser 1.4 |
| Real-Time | `ws` 8.23 WebSocket server and in-memory simulation |
| Testing | Vitest 5.1, Supertest 7.3 |
| Infrastructure | Docker, Nginx 1.27 Alpine, Docker Compose, GitHub Actions |

## Screenshots

No screenshots are currently present under `docs/screenshots/`.

## RBAC Role Matrix

| Capability | Admin | Dispatcher | Driver |
|---|---:|---:|---:|
| Read hubs, stops, vehicles, analytics | Yes | Yes | Yes |
| Register public account | Yes | Yes | Yes |
| Create vehicle | Yes | Yes | No |
| Update vehicle / status | Yes | Yes | No |
| Delete vehicle | Yes | No | No |
| View live Fleet Monitor | Yes | Yes | Yes |
| Start, pause, reset, or change live simulation speed | Yes | Yes | No |

Public registration creates a `driver` account. The backend enforces these roles independently of frontend controls.

## Demo Accounts

The seed script creates these local accounts with the shared password `Demo@1234`.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@ecoroute.demo` | `Demo@1234` |
| Dispatcher | `dispatcher@ecoroute.demo` | `Demo@1234` |
| Driver | `driver@ecoroute.demo` | `Demo@1234` |

## Local Setup

Clone the repository:

```powershell
git clone https://github.com/Sid-1507/milewise.git
```

No `.env.example` file exists in the repository. Create a root `.env` containing placeholder or local values for the variables referenced by the application:

```dotenv
DATABASE_URL=<postgresql-connection-string>
DATABASE_SSL=false
JWT_SECRET=<at-least-16-characters>
CLIENT_ORIGIN=http://localhost:5173
PORT=5000
VITE_GOOGLE_MAPS_API_KEY=<google-maps-and-routes-api-key>
VITE_API_URL=
VITE_WS_URL=
```

Vite reads `VITE_GOOGLE_MAPS_API_KEY`, `VITE_API_URL`, and `VITE_WS_URL` from the configured Vite env directory. The server reads root `.env` values for `DATABASE_URL`, `DATABASE_SSL`, `JWT_SECRET`, `CLIENT_ORIGIN`, and `PORT`.

Install dependencies and initialize the database:

```powershell
npm --prefix server ci
npm --prefix client ci
docker compose up -d db
npm --prefix server run db:migrate
npm --prefix server run db:seed
```

Start the API and client in separate terminals:

```powershell
npm --prefix server run dev
```

```powershell
npm --prefix client run dev
```

The client development server runs through Vite at `http://localhost:5173` and proxies `/api` and `/ws` to `http://localhost:5000`.

## Docker Build & Run

The existing `db` service remains available for local PostgreSQL. The `server` and `client` services use the `fullstack` profile.

Set placeholders such as `JWT_SECRET` and `VITE_GOOGLE_MAPS_API_KEY` in your shell or root `.env`; do not commit real secrets.

```powershell
docker compose --profile fullstack up --build
```

- Web client: `http://localhost:8080`
- API: `http://localhost:5000`
- PostgreSQL: `localhost:5432`

Docker Compose defaults database credentials to `ecoroute`, `ecoroute_dev`, and `ecoroute`; override `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` if needed. The server image runs `dist/index.js` as the non-root `node` user. The client image uses Nginx for SPA fallback and proxies `/api` and `/ws` to `server:5000`.

## Testing & Verification

```powershell
npm --prefix server test
npm --prefix server run test:watch
npm --prefix server run typecheck
npm --prefix server run build
npm --prefix client run typecheck
npm --prefix client run lint
npm --prefix client run build
```

The server test setup replaces PostgreSQL with a Vitest mock and supplies test-only JWT and database environment values, so API tests do not connect to Neon or Google Maps/Routes services.

## API & WebSocket Reference

### REST API

| Method | Path | Authentication / role |
|---|---|---|
| `GET` | `/api/health` | Public |
| `POST` | `/api/auth/register` | Public; creates `driver` |
| `POST` | `/api/auth/login` | Public |
| `POST` | `/api/auth/logout` | Public |
| `GET` | `/api/auth/me` | Authenticated |
| `GET` | `/api/hubs` | Authenticated |
| `GET` | `/api/hubs/:hubId/stops` | Authenticated |
| `GET` | `/api/vehicles` | Authenticated; optional `?status=active\|maintenance\|retired` |
| `GET` | `/api/vehicles/:id` | Authenticated |
| `POST` | `/api/vehicles` | Admin or dispatcher |
| `PATCH` | `/api/vehicles/:id` | Admin or dispatcher |
| `DELETE` | `/api/vehicles/:id` | Admin |
| `GET` | `/api/analytics/summary?days=7\|14\|30&hubId=<id>` | Authenticated |

### `/ws/live` WebSocket

Connections require the `ecoroute_token` HttpOnly JWT cookie.

**Incoming client messages**

| Message type | Payload |
|---|---|
| `sim:ping` | `{ "type": "sim:ping" }` |
| `sim:control` | `{ "type": "sim:control", "action": "start\|pause\|reset" }` |
| `sim:speed` | `{ "type": "sim:speed", "speed": 1\|2\|4 }` |

**Outgoing server messages**

| Message type | Purpose |
|---|---|
| `snapshot` | Initial fleet and hub snapshot |
| `telemetry` | Periodic vehicle positions and telemetry |
| `sim:status` | Simulation running state, speed, and connected clients |
| `pong` | Response to `sim:ping` |
| `error` | Invalid message or insufficient simulation-control permissions |

## Key Engineering Decisions

- HttpOnly JWT cookies protect REST and WebSocket authentication, while middleware and frontend route/control checks enforce role boundaries.
- Google Routes API traffic-aware requests use a native TypeScript encoded-polyline decoder, avoiding a runtime polyline dependency.
- Fleet simulation runs in memory and automatically pauses and clears timers when the final WebSocket client disconnects.
- PostgreSQL is mocked behind `vi.mock` for offline Supertest integration coverage, with no live Neon or Google API calls.
- Multi-stage Node and Nginx images plus GitHub Actions server, client, and Docker build jobs keep production artifacts reproducible.
