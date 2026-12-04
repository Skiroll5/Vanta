# Vanta

A video platform that watermarks every viewer's stream so a leaked copy can be traced back to the account it came from.

## Stack

| Part | Tech |
|---|---|
| Frontend (`web/`) | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| API (`services/api/`) | Express, TypeScript, Drizzle ORM, JWT (jose), bcryptjs |
| Database | PostgreSQL 17 (Docker), pgAdmin for browsing it |
| Planned | RabbitMQ and a Python worker for watermarking |

## Repository layout

```
vanta/
├── docker-compose.yml        Postgres and pgAdmin
├── web/                      React app
│   └── src/
│       ├── components/       AppShell, Sidebar, route guards, ui/ (shadcn)
│       ├── config/nav.ts     sidebar menu and who may see each item
│       ├── lib/              api.ts (fetch helper), auth.tsx (session context)
│       └── pages/            Login, Home, Users
└── services/api/             Express API
    ├── drizzle/              generated SQL migrations
    └── src/
        ├── db/               schema.ts, connection, seed script
        ├── middleware/       requireAuth, requireRole
        └── routes/           auth (/login, /me), users (/users)
```

## Prerequisites

- Node.js 24 or newer
- Docker Desktop, running

## First-time setup

From the repository root:

```powershell
docker compose up -d
```

Create the environment files by copying the examples:

```powershell
Copy-Item services/api/.env.example services/api/.env
Copy-Item web/.env.example web/.env
```

Then edit `services/api/.env`:

- `DATABASE_URL=postgres://vanta:vanta_dev@localhost:5432/vanta` (the values from `docker-compose.yml`)
- `JWT_SECRET=` a long random string. Generate one with:

```powershell
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Install packages, create the tables and add two dev users:

```powershell
cd services/api
npm install
npm run db:migrate
npm run db:seed
```

```powershell
cd ../../web
npm install
```

## Running it

Two terminals.

API (http://localhost:3001):

```powershell
cd services/api
npm run dev
```

Web app (http://localhost:5173):

```powershell
cd web
npm run dev
```

The browser only talks to the web app. Vite forwards anything under `/api` to the API (see `web/vite.config.ts`), so there is no CORS setup.

## Dev accounts

Created by `npm run db:seed`. Local development only.

| Email | Password | Role |
|---|---|---|
| admin@vanta.local | password | admin |
| viewer@vanta.local | password | viewer |

pgAdmin is at http://localhost:5050 (`admin@example.com` / `admin_dev`). To connect it to the database, use host `postgres` (the service name, not `localhost`), port `5432`, database `vanta`, user `vanta`, password `vanta_dev`.

## How authentication works

1. `POST /login` checks the password against the bcrypt hash in Postgres, signs a JWT that lasts one hour, and sets it in an `httpOnly`, `SameSite=Lax` cookie (`vanta_session`). JavaScript on the page can never read it.
2. The browser sends the cookie on every same-origin request by itself. The Vite proxy keeps the API same-origin during development.
3. On page load the web app calls `GET /me` to learn whether a session exists (`web/src/lib/auth.tsx`). `POST /logout` clears the cookie.
4. `requireAuth` verifies the signature and expiry. `requireRole('admin')` checks the role claim. The server is the only real enforcement.
5. The UI hides what a role may not use (`web/src/config/nav.ts`, `RoleRoute`), which is only a convenience. A 401 response clears the session in the UI and returns the user to the login page.

## Useful commands

| Where | Command | What it does |
|---|---|---|
| `services/api` | `npm run db:generate` | Write a new SQL migration after editing `src/db/schema.ts` |
| `services/api` | `npm run db:migrate` | Apply pending migrations |
| `services/api` | `npm run db:seed` | Insert the dev users (safe to run twice) |
| `services/api` | `npx tsc` | Type-check |
| `web` | `npx tsc -b` | Type-check |
| `web` | `npm run lint` | Lint |
| root | `docker compose down` | Stop the containers (data is kept in volumes) |

## Known limits (proof of concept)

- The session cookie is not marked `Secure` outside production, and there is no CSRF token beyond `SameSite=Lax`.
- The sidebar layout is desktop-first.
- There are no automated tests yet.
