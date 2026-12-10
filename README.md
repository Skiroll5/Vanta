# Vanta

A video platform that watermarks every viewer's stream so a leaked copy can be traced back to the account it came from.

## Stack

| Part | Tech |
|---|---|
| Frontend (`web/`) | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| API (`services/api/`) | Express, TypeScript, Drizzle ORM, JWT (jose), bcryptjs |
| Database | PostgreSQL 17 (Docker), pgAdmin for browsing it |
| Queue | RabbitMQ (Docker) |
| Storage | SeaweedFS S3 API (Docker locally, a VPS for the demo) |
| Worker (`worker/`) | Python (uv), aio-pika; a thin bridge between RabbitMQ and Modal |
| Modal app (`modal_app/`, `core/`) | Python; watermarks videos on GPUs, and reads watermarks back from leaked recordings |

## Repository layout

```
vanta/
├── docker-compose.yml        Postgres, pgAdmin, RabbitMQ, SeaweedFS
├── infra/rabbitmq/           definitions.json (exchanges and queues), rabbitmq.conf
├── infra/seaweedfs/          s3.json (local dev S3 key and secret)
├── infra/vps/                SeaweedFS-only compose file for the VPS (not deployed from here)
├── modal_app/app.py          the Modal app `vanta` (ingest generator, GPU Embedder, forensic)
├── core/                     watermark embed / package / quality-gate code that runs on Modal
├── web/                      React app
│   └── src/
│       ├── components/       AppShell, Sidebar, route guards, course cards, ui/ (shadcn)
│       ├── config/nav.ts     sidebar menu and who may see each item
│       ├── lib/              api.ts (fetch helper), useApi.ts, auth.tsx (session context)
│       └── pages/            Login, Home, Users, Courses, CourseDetail
├── services/api/             Express API
│   ├── drizzle/              generated SQL migrations
│   └── src/
│       ├── db/               schema.ts, connection, seed script
│       ├── lib/              bus.ts (RabbitMQ), storage.ts (S3), videoEvents.ts, parseBody.ts
│       ├── middleware/       requireAuth, requireRole
│       └── routes/           auth, users, courses (/courses), videos (/courses/:id/videos)
└── worker/                   Python bridge (bus.py, modal_runner.py, ingest.py, forensic.py)
```

## Courses and invitation codes

A teacher creates a course; it gets a random invitation code (shown on the course page, can be regenerated). A student enters the code on the Courses page to join. Teachers see only their own courses, students only the ones they joined, admins all of them.

## Video upload pipeline

```
API --raw/<id>.mp4--> S3 bucket
API --ingest.video--> RabbitMQ --> worker --remote_gen(video_id, raw_key, tag)--> Modal
Modal: S3 raw --> probe, embed on GPU, package, quality gate --> S3 hls/<id>/720p/<k>_A.ts, <k>_B.ts, manifest.json
worker <-- progress dicts from Modal; publishes video.progress / video.ready / video.failed --> API --> videos row
```

1. A teacher (or admin) uploads a video on the course page. The API streams it into the S3 bucket as `raw/<videoId><ext>` (deleting its temp file) and publishes `ingest.video`.
2. The worker is only a bridge: it calls the Modal function `ingest` and turns every progress update (`probe`, `download`, `embed i/N`, `package`, `upload i/N`) into a `video.progress` event.
3. Modal downloads the raw video from S3, uses its Volume `vanta-jobs` only as scratch space shared between the CPU and GPU containers, uploads the segments to S3 and writes `hls/<id>/manifest.json` last. If a job is redelivered and the manifest already exists, Modal returns it without redoing the work.
4. Any error in the worker (Modal not deployed, quality gate failed, ...) becomes `video.failed` with the message, so the page shows `failed` instead of `processing` forever.
5. The API consumes the events and updates the `videos` row; the web page polls every 2 s. Students see only `ready` videos.

## Playback

Every user gets the same playlist (`/api/videos/<id>/720p.m3u8`) and the same segment URLs (`/api/media/<id>/720p/<k>.ts`). The API is the gateway: for each segment request it checks the cookie and that the user manages the course or is enrolled, then streams `hls/<id>/720p/<k>_A.ts` or `<k>_B.ts` from S3, depending on bit `k mod 16` of the student's code. The client never learns which variant it got. Because the same URL returns different bytes per student, segments are sent with `Cache-Control: private`. The access check and the code are remembered in memory for 60 s per (user, video), so most segment requests need no database query (a removed student keeps access for up to 60 s).

A student's code comes from `enrollments.code_index`: unique per course, handed out from a per-course counter (`courses.next_code_index`) when the student joins, never reused even after removal, so a course holds at most 127 people (the 16-bit code table has 128 words, any two at least 6 bits apart; word 0, all variant A, is never handed out). The table is shuffled per course with a secret derived from `WATERMARK_SEED` (`services/api-py/codebook.py`), which only the API knows. Teachers and admins get their own code too: the first time one streams a video of the course, the API takes the next index from the same counter and stores it in `staff_codes`, so every person who ever streamed the course has a distinct code. Every viewer is also recorded in `video_views` (video, user, first time seen), written when the access check runs, so about once a minute per viewer. With `DEMO_HUD=true` the API also answers `/api/videos/<id>/my-code` and the player shows which variant the current segment is; with it off that route is 404.

## Watermark structure

The watermark has two layers: an invisible **payload** inside every segment, and a per-person **code** that decides which variant of each segment a person receives.

**1. Segment payload: 16 bits, inside every frame and the audio** (`core/payload.py`)

```
| position (4) | tag (4) | crc (3) | variant (5) |
```

| Field | Bits | Meaning |
|---|---|---|
| position | 4 | segment index `k mod 16`: which bit of the code this segment carries |
| tag | 4 | which video it is (`int(video_id[:2], 16) mod 16`), so a leak is narrowed to the right upload(s) |
| crc | 3 | CRC-3 (x³+x+1) of position + tag: a damaged read fails it and is dropped |
| variant | 5 | `00000` in the A copy, `11111` in the B copy, read by majority |

Every 2 s segment is encoded twice, as A and as B, which differ only in the variant field. VideoSeal carries 256 bits per frame, so the 16 bits are repeated 16 times and the detector averages the copies. AudioSeal carries the same 16 bits in the soundtrack. Because each segment says its own position, the detector does not need the leak to start at the beginning or play at normal speed: it fits a clock to the positions it reads (`core/clock.py`).

**2. Person code: 16 bits, one per segment, repeating every 32 s** (`services/api-py/codebook.py`)

A person's code is 16 bits. Bit `k mod 16` says whether they get segment `k` as A (0) or B (1). With 2 s segments the pattern repeats every 32 s, so a leak of about **32 s or more** shows every bit.

- The code table is a 16-bit lexicode with minimum Hamming distance 6, which gives 128 words. Any two codes differ in at least 6 of the 16 segments.
- Word 0 (all A) is never handed out, so **a course holds at most 127 people: students plus staff who have streamed it.** Each person gets the next index from `courses.next_code_index`, and an index is never reused.
- The table is shuffled per course with HMAC-SHA256(`WATERMARK_SEED`, course id), so without the seed nobody can tell which code belongs to whom.

Raising the limit means longer codes: more bits give more words at the same distance, but a leak must then be longer to show every bit.

## Forensics: a leaked recording to the student it came from

```
teacher uploads leak --> API --leaks/<case>.mp4--> S3
API --forensic.case {case_id, leak_key}--> RabbitMQ --> forensic worker --remote_gen--> Modal `forensic` (T4 GPU)
Modal: S3 leak --> detect windows (video + audio) --> vote tag --> fit clock --> evidence {tag, llr, observed, clock}
worker <-- progress, evidence; publishes case.progress / case.done / case.failed --> API (case_events.py) decides --> cases row
```

**Modal measures, the API decides.** Modal never sees who is in the course or anyone's secret code: it is a pure detector. The API holds `WATERMARK_SEED`, the enrollments and the viewing records, so it is the one that names a person.

1. On the course page a teacher (or admin) uploads the leaked recording in the *Leak investigation* card (`POST /courses/<id>/cases`, no video to choose). The API stores it as `leaks/<caseId><ext>`, creates a `cases` row (queued) and publishes `forensic.case` with only the case id and the file key. It answers 400 up front if nobody has a `video_views` row for any video of the course.
2. The forensic worker is a bridge like the ingest worker: it calls the Modal function `forensic(case_id, leak_key)` and relays `download`, `video`, `audio`, `score` progress as `case.progress`.
3. Modal runs detection on a **T4 GPU** (VideoSeal on CPU is far too slow for a 2-minute recording). It reads the watermark in short windows, votes the video tag, fits the playback clock (`core/clock.py`: the leak may be trimmed or sped up) and adds up A/B evidence per code position (`core/attribute.py`). It returns only measurements: `{tag, llr[16], observed, clock}`. "No watermark found" is a failure.
4. The worker publishes `case.done` with the evidence (or `case.failed`, no retry). The API's `api.events` queue is bound to `case.*` as well as `video.*`.
5. On `case.done` the API (`case_events.py`) takes the videos of the course whose tag (`video_tag`) equals the evidence tag, then the people with a code in the course (enrolled students, plus teachers or admins in `staff_codes`) who have a `video_views` row for one of those videos, and scores their codes (`codebook.code_for`). The tag only narrows the shortlist (it has 16 values, so two videos can share one); the codes decide who is named. If no video has that tag, or nobody streamed one, the case ends `INCONCLUSIVE` with a short reason (not failed).
6. **Verdict rule** (`services/api-py/verdict.py`): a person is named (`IDENTIFIED`) only if the best candidate's posterior probability is at least 0.95 and the best and runner-up codes differ in at least 3 code positions that were actually observed in the leak (`K_MIN`), and the best code also matches the hard A/B reading of at least 80% of the observed positions (`MIN_MATCH`, 13 of 16). That last check is absolute: the posterior only compares candidates with each other, so without it a leak from someone not on the list (a removed student) would be pinned on whoever fits least badly. Otherwise the result is `INCONCLUSIVE` and only the shortlist is shown: it is better to name nobody than to accuse the wrong student. The verdict also stores the matched video titles and when the named person first streamed them.

Run the forensic worker (needs Modal credentials and a deployed `vanta` app, see above):

```powershell
cd worker
uv run --env-file .env python forensic.py
```

On Windows, deploy Modal with UTF-8 forced: `$env:PYTHONUTF8=1; $env:PYTHONIOENCODING="utf-8"; uv run --project worker modal deploy modal_app/app.py`.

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

Also add to `services/api/.env` (the examples file has them; the values match `docker-compose.yml` and `infra/seaweedfs/s3.json`):

```
RABBITMQ_URL=amqp://vanta:vanta_dev@localhost:5672/
S3_ENDPOINT=http://localhost:8333
S3_ACCESS_KEY=vanta_dev_key
S3_SECRET_KEY=vanta_dev_secret
S3_BUCKET=vanta
```

Create the bucket once (SeaweedFS starts empty):

```powershell
echo "s3.bucket.create -name vanta" | docker compose exec -T seaweedfs weed shell
```

Install packages, create the tables and add the dev users:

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

## Worker setup (video processing)

Needs [uv](https://docs.astral.sh/uv/). ffmpeg is not needed locally (Modal does the work). The worker needs Modal credentials: run `modal token set` once (writes `~/.modal.toml`) or set `MODAL_TOKEN_ID` and `MODAL_TOKEN_SECRET`.

```powershell
cd worker
Copy-Item .env.example .env
uv sync
```

### Modal app (once, and after every change to `modal_app/` or `core/`)

Modal must reach the bucket over the internet, so `S3_ENDPOINT` here is the VPS address (see below), not `localhost`. Create the secret (replace the values), then deploy from the repo root:

```powershell
modal secret create vanta-s3 S3_ENDPOINT=https://s3.vantaseal.it S3_ACCESS_KEY=... S3_SECRET_KEY=... S3_BUCKET=vanta
modal deploy modal_app/app.py
```

The API and the bucket the worker's jobs use must be the same bucket, so for the demo set the API's `S3_*` variables to the same VPS endpoint and key.

### SeaweedFS on the VPS

Modal runs in the cloud, so the bucket must be reachable from the internet. On the VPS, SeaweedFS runs next to the shared edge Caddy (`~/edge`), which serves it at `https://s3.vantaseal.it`. S3 is not published: Caddy reaches it as `vanta-seaweedfs:8333` over the `edge` Docker network. The filer UI is published on the VPS's localhost only (it has no login): `ssh -L 8888:127.0.0.1:8888 debian@<vps>`, then http://localhost:8888. Files: `infra/vps/`.

1. DNS: an `A` record `s3` pointing to the VPS (no Cloudflare proxy, so Caddy can get the certificate).
2. Copy `infra/vps/` to the VPS (`~/vanta-storage`). In `s3.json` replace `CHANGE_ME_KEY` / `CHANGE_ME_SECRET` with your own random values (`openssl rand -hex 20`). Keep the real values only on the VPS.
3. `docker compose up -d`, then create the bucket: `echo "s3.bucket.create -name vanta" | docker compose exec -T seaweedfs weed shell`.
4. `cp vantaseal.caddy ~/edge/sites/`, then in `~/edge`: `docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile` and, if valid, `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile`. A bad config is refused and the other sites keep running.

S3 requests are signed (SigV4), so the secret key itself never travels; HTTPS keeps the video data private.

RabbitMQ (management UI http://localhost:15672, login `vanta` / `vanta_dev`) starts with `docker compose up -d`. The queues `ingest`, `api.events` and `dead-letter` are created from `infra/rabbitmq/definitions.json`.

## Running it

Three terminals.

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

Worker:

```powershell
cd worker
uv run --env-file .env python ingest.py
```

The browser only talks to the web app. Vite forwards anything under `/api` to the API (see `web/vite.config.ts`), so there is no CORS setup.

## Dev accounts

Created by `npm run db:seed`. Local development only.

| Email | Password | Role |
|---|---|---|
| admin@vanta.local | password | admin |
| teacher@vanta.local | password | teacher |
| student1@vanta.local | password | student |
| student2@vanta.local | password | student |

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
| `services/api` | `npx tsc --noEmit` | Type-check |
| `web` | `npx tsc -b` | Type-check |
| `web` | `npm run lint` | Lint |
| `worker` | `uv run --env-file .env python ingest.py` | Start the ingest worker |
| `worker` | `uv run --env-file .env python forensic.py` | Start the forensic worker |
| root | `docker compose down` | Stop the containers (data is kept in volumes) |

## Known limits (proof of concept)

- The session cookie is not marked `Secure` outside production, and there is no CSRF token beyond `SameSite=Lax`.
- The sidebar layout is desktop-first.
- There are no automated tests yet.
- Files live in an S3 bucket (SeaweedFS) behind `lib/storage.ts`; there is no reverse proxy in the repo (Caddy for the VPS is described, not configured), and the dev key and secret are in git.
- The API plays the catalog role; there is no separate catalog service, no realtime/SSE service (the page polls) and no Grafana/Loki logging.
- Forensics: any failure marks the case `failed` (no retry); the verdict is only as good as the leak (very short or heavily damaged recordings give `INCONCLUSIVE`).
- Future work (production version of playback): Caddy `forward_auth` to the API plus a CDN edge in front of the segments, instead of the API streaming every segment itself.
- Worker: Modal is the only processing backend (no local CPU/torch path). Any processing error marks the video `failed` (no retry); there is no outbox, backoff or cleanup of old files in the bucket.
- The API, web app and worker have no Dockerfiles; they run directly on the host.
