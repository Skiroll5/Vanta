# Vanta

**Vanta Learn**, an e-learning platform whose lectures are *Secured by Vanta*: every viewer's stream is invisibly watermarked, so a leaked copy can be traced back to the account it came from.

The UI and its user stories are described in [docs/ui-redesign.md](docs/ui-redesign.md).

## Stack

| Part | Tech |
|---|---|
| Frontend (`web/`) | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| API (`services/api/`) | Python (uv), FastAPI, async SQLAlchemy + Alembic, JWT (PyJWT), bcrypt, numpy (the verdict) |
| Database | PostgreSQL 17 (Docker), pgAdmin for browsing it |
| Queue | RabbitMQ (Docker) |
| Storage | SeaweedFS S3 API (Docker locally, a VPS for the demo) |
| Worker (`worker/`) | Python (uv), aio-pika; a thin bridge between RabbitMQ and Modal |
| Modal app (`modal_app/`, `core/`) | Python; watermarks videos on GPUs, and reads watermarks back from leaked recordings |
| Containers | Docker Compose: one container per program (API, two workers, web app on nginx) next to the databases and queue |
| Logs | Grafana, Loki and Alloy: every container's output in one place, the app's as JSON lines |

## Repository layout

```
vanta/
├── docker-compose.yml        everything: Postgres, pgAdmin, RabbitMQ, SeaweedFS, the app, Grafana/Loki/Alloy
├── infra/rabbitmq/           definitions.json (exchanges and queues), rabbitmq.conf
├── infra/loki/, infra/alloy/ Loki's config; Alloy's pipeline (Docker logs -> Loki)
├── infra/grafana/            the Loki data source and the "Vanta Learn" dashboard, loaded at start-up
├── infra/seaweedfs/          s3.json (local dev S3 key and secret)
├── infra/vps/                SeaweedFS-only compose file for the VPS (not deployed from here)
├── modal_app/app.py          the Modal app `vanta` (ingest generator, GPU Embedder, forensic)
├── core/                     the watermark, run on Modal: header, embed, detect, clock fit, evidence, HLS
├── web/                      React app (Dockerfile + nginx.conf: built, then served by nginx)
│   └── src/
│       ├── components/       AppShell, sidebar, route guards, course, player, investigation, users, ui/ (shadcn)
│       ├── config/nav.ts     sidebar menu and who may see each item
│       ├── lib/              api.ts (fetch helper), useApi.ts, auth.tsx (session context), types.ts, format.ts
│       └── pages/            Login, Signup, Dashboard, Courses, CourseDetail, Lecture, Investigations, Users, Profile
├── services/api/             FastAPI API (see its README.md for every file)
│   ├── alembic/versions/     database migrations
│   ├── routes/               courses, videos, playback, cases, users
│   ├── main.py, auth.py      app startup, login and the current_user / require_role checks
│   ├── models.py, db.py      tables and the database session; seed.py adds the dev users
│   ├── codebook.py           per-person watermark codes; verdict.py decides who leaked
│   ├── bus.py, storage.py    RabbitMQ and S3; video_events.py, case_events.py apply worker events
│   └── logs.py               JSON log lines (the worker has the same file)
├── worker/                   Python bridge (bus.py, modal_runner.py, ingest.py, forensic.py); one image, two containers
└── start.cmd                 local only (git-ignored): `docker compose up -d --build`, optionally after a Modal deploy
```

## Courses and invitation codes

A teacher (or an admin, on a teacher's behalf) creates a course; it gets a random invitation code (Students tab of the course, can be regenerated). Anyone can sign up, but only as a student; teachers and admins are created by an admin on the Users page. A student joins by entering the code (Courses → Join course), or the teacher adds them by email. Teachers see only their own courses, students only the ones they joined, admins all of them.

Removing a student is a soft removal: they lose access at once, but their enrollment row (and so their watermark code) stays, so a leak of a lecture they watched can still be traced to them. If they come back they get the same code.

## Video upload pipeline

```
API --raw/<id>.mp4--> S3 bucket
API --ingest.video--> RabbitMQ --> worker --remote_gen(video_id, raw_key, tag)--> Modal
Modal: S3 raw --> probe, embed on GPU, package --> S3 hls/<id>/720p/<k>_A.ts, <k>_B.ts, manifest.json
worker <-- progress dicts from Modal; publishes video.progress / video.ready / video.failed --> API --> videos row
```

1. A teacher (or admin) uploads a video on the course page. The API streams it into the S3 bucket as `raw/<videoId><ext>` (deleting its temp file) and publishes `ingest.video`.
2. The worker is only a bridge: it calls the Modal function `ingest` and turns every progress update (`download`, `probe`, `embed i/N` per segment, `package`, `upload i/N`) into a `video.progress` event. It also times each stage; the timings are stored in the video's report, and the API returns `processingSeconds` (upload stored to ready) with them.
3. Modal downloads the raw video from S3, uses its Volume `vanta-jobs` only as scratch space shared between the CPU and GPU containers, uploads the segments to S3 and writes `hls/<id>/manifest.json` last. If a job is redelivered and the manifest already exists, Modal returns it without redoing the work.
4. Any error in the worker (Modal not deployed, an unreadable video, ...) becomes `video.failed` with the message, so the page shows `failed` instead of `processing` forever.
5. The API consumes the events and updates the `videos` row; the course page polls every 1.5 s while a lecture is processing. Students see only `ready` videos.

## Playback

Every user gets the same playlist (`/api/videos/<id>/720p.m3u8`) and the same segment URLs (`/api/media/<id>/720p/<k>.ts`). The API is the gateway: for each segment request it checks the cookie and that the user manages the course or is enrolled, then streams `hls/<id>/720p/<k>_A.ts` or `<k>_B.ts` from S3, depending on bit `k mod 16` of the student's code. The client never learns which variant it got. Because the same URL returns different bytes per student, segments are sent with `Cache-Control: private`. The access check and the code are remembered in memory for 60 s per (user, video), so most segment requests need no database query (a removed student keeps access for up to 60 s).

A student's code comes from `enrollments.code_index`: unique per course, handed out from a per-course counter (`courses.next_code_index`) when the student joins, never reused. Removing a student is soft (`enrollments.removed_at`): they lose access but keep their row and code, so a removed student who leaked can still be named, and re-joining gives the same code. So a course holds at most 127 people (the 16-bit code table has 128 words, any two at least 6 bits apart; word 0, all variant A, is never handed out). The table is shuffled per course with a secret derived from `WATERMARK_SEED` (`services/api/codebook.py`), which only the API knows. Teachers and admins get their own code too: the first time one streams a video of the course, the API takes the next index from the same counter and stores it in `staff_codes`, so every person who ever streamed the course has a distinct code. Every viewer is also recorded in `video_views` (video, user, first time seen), written when the access check runs, so about once a minute per viewer. With `DEMO_HUD=true` the API also answers `/api/videos/<id>/my-code` and the player shows the viewer's 16-position A/B code with the segment playing now lit up (`web/src/components/player/WatermarkHud.tsx`); with it off that route is 404.

### The on-screen code

The invisible watermark survives a download or a screen recording, but not a phone filming the screen. So the player also shows a visible code, which a camera does capture:

- **One code per viewing session.** Each time the player opens it calls `POST /api/videos/<id>/sessions` (same access check as playback) and gets a random 7-character code (`K7Q-M4XP`), stored in `viewing_sessions` with the viewer, the lecture and the time (`services/api/routes/sessions.py`). The code says nothing by itself: only the course's staff can turn it into a person, with *Look up an on-screen code* on the Investigations page (`GET /api/viewing-sessions/<code>`; dashes and lowercase are fine).
- **Drawn into the picture.** The `<video>` element is invisible; a canvas draws its frames and the code into the same pixels (`web/src/components/player/useCodeCanvas.ts`), so there is no separate element to delete. The code is part of the player's *Secured by Vanta* seal ("Secured by Vanta · K7Q-M4XP"), always visible in a corner of the picture itself, not on the black bars around it. It stays still and every 3–5 minutes fades over to another corner, so no single crop keeps it out of a whole lecture. No code, no playback.
- **Tamper guard** (`useTamperGuard.ts`): every second, and at once when the canvas's or video's style changes, the player checks that the canvas is in place, visible and full size, that nothing inside the player covers the code (the page's own header, menus and notifications may pass over it, so a cover laid over the whole page is not caught), that the bare video stays hidden (picture-in-picture is turned off and counts as tampering), and that the canvas drawing functions are the browser's own. If not, playback stops, and the player reports it (`POST /api/viewing-sessions/<code>/tampering`): the count is kept with the session and shown in the lookup, and the API logs a `possible tampering` warning.

This raises the bar, it is not a lock: whoever controls the browser can also switch the guard off, and a download script gets the segments without any visible code. That is accepted: a downloaded copy still carries the invisible watermark, so the visible code only has to cover what the watermark cannot (a camera), and removing it takes deliberate effort that usually leaves a tampering report. Burning a per-viewer code into the video on the server would make it truly unremovable, but every segment exists only as variants A and B shared by everyone, so it would mean re-encoding every segment for every viewer (future work).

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

**2. Person code: 16 bits, one per segment, repeating every 32 s** (`services/api/codebook.py`)

A person's code is 16 bits. Bit `k mod 16` says whether they get segment `k` as A (0) or B (1). With 2 s segments the pattern repeats every 32 s, so a leak of about **32 s or more** shows every bit.

- The code table is a 16-bit lexicode with minimum Hamming distance 6, which gives 128 words. Any two codes differ in at least 6 of the 16 segments.
- Word 0 (all A) is never handed out, so **a course holds at most 127 people: students plus staff who have streamed it.** Each person gets the next index from `courses.next_code_index`, and an index is never reused.
- The table is shuffled per course with HMAC-SHA256(`WATERMARK_SEED`, course id), so without the seed nobody can tell which code belongs to whom.

Raising the limit means longer codes: more bits give more words at the same distance, but a leak must then be longer to show every bit.

## Forensics: a leaked recording to the student it came from

```
teacher uploads leak --> API --leaks/<case>.mp4--> S3
API --forensic.case {case_id, leak_key}--> RabbitMQ --> forensic worker --remote_gen--> Modal `Forensic.analyse` (T4 GPU)
Modal: S3 leak --> detect windows (video + audio) --> vote tag --> fit clock --> evidence {tag, llr, observed, clock}
worker <-- progress, evidence; publishes case.progress / case.done / case.failed --> API (case_events.py) decides --> cases row
```

**Modal measures, the API decides.** Modal never sees who is in the course or anyone's secret code: it is a pure detector. The API holds `WATERMARK_SEED`, the enrollments and the viewing records, so it is the one that names a person.

1. On the course page a teacher (or admin) uploads the leaked recording in the *Leak investigation* card (`POST /courses/<id>/cases`, no video to choose). The API stores it as `leaks/<caseId><ext>`, creates a `cases` row (queued) and publishes `forensic.case` with only the case id and the file key. It answers 400 up front if nobody has a `video_views` row for any video of the course.
2. The forensic worker is a bridge like the ingest worker: it calls `Forensic().analyse(case_id, leak_key)` on Modal and relays `download`, `video`, `audio`, `score` progress as `case.progress`.
3. Modal runs detection on a **T4 GPU** (VideoSeal on CPU is far too slow for a 2-minute recording). It reads the watermark in short windows, votes the video tag, fits the playback clock (`core/clock.py`: the leak may be trimmed or sped up) and adds up A/B evidence per code position (`core/attribute.py`). It returns only measurements: `{tag, llr[16], observed, clock}`, or `{watermark: false}` when no tag stands out from chance; the API turns that into an `INCONCLUSIVE` case with a reason, not a failure.
4. The worker publishes `case.done` with the evidence (or `case.failed`, no retry). The API's `api.events` queue is bound to `case.*` as well as `video.*`.
5. On `case.done` the API (`case_events.py`) takes the videos of the course whose tag (`video_tag`) equals the evidence tag, then the people with a code in the course (enrolled students, plus teachers or admins in `staff_codes`) who have a `video_views` row for one of those videos, and scores their codes (`codebook.code_for`). The tag only narrows the shortlist (it has 16 values, so two videos can share one); the codes decide who is named. If no video has that tag, or nobody streamed one, the case ends `INCONCLUSIVE` with a short reason (not failed).
6. **Verdict rule** (`services/api/verdict.py`): a person is named (`IDENTIFIED`) only if the best candidate's posterior probability is at least 0.95 and the best and runner-up codes differ in at least 3 code positions that were actually observed in the leak (`K_MIN`), and the best code also matches the hard A/B reading of at least 80% of the observed positions (`MIN_MATCH`, 13 of 16). That last check is absolute: the posterior only compares candidates with each other, so without it a leak from someone not on the list would be pinned on whoever fits least badly. That happens when the recording is of another course's lecture that carries the same video tag (there are only 16): its code comes from that course's table. Removed students are not such a case: they stay on the list, so a removed student who leaked can still be named. Otherwise the result is `INCONCLUSIVE` and only the shortlist is shown: it is better to name nobody than to accuse the wrong student. The verdict also stores the matched video titles and when the named person first streamed them.

The forensic worker runs as the `forensic` container; it needs Modal credentials and a deployed `vanta` app (see Worker setup).

## Prerequisites

- Docker Desktop, running (it runs everything)
- [uv](https://docs.astral.sh/uv/) and the root `.venv` (`uv venv --python 3.12`, then `uv pip install -r requirements.txt`): for the Modal CLI and the editor
- Node.js 24 or newer: only to run the web app with Vite while working on it (see Running it)

## First-time setup

Create the environment files by copying the examples:

```powershell
Copy-Item services/api/.env.example services/api/.env
Copy-Item web/.env.example web/.env
```

Then edit `services/api/.env`:

- `DATABASE_URL=postgres://vanta:vanta_dev@localhost:5432/vanta` (the values from `docker-compose.yml`). Inside Docker the API uses host `postgres` instead: `docker-compose.yml` sets `DATABASE_URL` and `RABBITMQ_URL` for the containers, and takes the rest from the `.env` files.
- `JWT_SECRET=` and `WATERMARK_SEED=`: two different long random strings. Generate each with:

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

- `DEMO_HUD=true` if the player should show the viewer's A/B code and the current segment's variant (for the demo).

The RabbitMQ and S3 values in the example match `docker-compose.yml` and `infra/seaweedfs/s3.json`.

Start everything (the API creates the tables when it starts), then add the dev users:

```powershell
docker compose up -d --build
docker compose exec api python seed.py
```

Create the bucket once (SeaweedFS starts empty):

```powershell
echo "s3.bucket.create -name vanta" | docker compose exec -T seaweedfs weed shell
```

## Worker setup (video processing)

ffmpeg is not needed locally (Modal does the work). The workers need Modal credentials: run `modal token set` once, which writes `~/.modal.toml`; `docker-compose.yml` mounts that file into both worker containers (read-only).

```powershell
Copy-Item worker/.env.example worker/.env
```

### Modal app (once, and after every change to `modal_app/` or `core/`)

Modal must reach the bucket over the internet, so `S3_ENDPOINT` here is the VPS address (see below), not `localhost`. Create the secret (replace the values), then deploy from the repo root:

```powershell
modal secret create vanta-s3 S3_ENDPOINT=https://s3.vantaseal.it S3_ACCESS_KEY=... S3_SECRET_KEY=... S3_BUCKET=vanta
start.cmd deploy
```

`start.cmd deploy` runs `modal deploy modal_app/app.py` with the root `.venv` and UTF-8 forced (Modal prints Unicode), then starts the containers.

The API and the bucket the worker's jobs use must be the same bucket, so for the demo set the API's `S3_*` variables to the same VPS endpoint and key.

### SeaweedFS on the VPS

Modal runs in the cloud, so the bucket must be reachable from the internet. On the VPS, SeaweedFS runs next to the shared edge Caddy (`~/edge`), which serves it at `https://s3.vantaseal.it`. S3 is not published: Caddy reaches it as `vanta-seaweedfs:8333` over the `edge` Docker network. The filer UI is published on the VPS's localhost only (it has no login): `ssh -L 8888:127.0.0.1:8888 debian@<vps>`, then http://localhost:8888. Files: `infra/vps/`.

1. DNS: an `A` record `s3` pointing to the VPS (no Cloudflare proxy, so Caddy can get the certificate).
2. Copy `infra/vps/` to the VPS (`~/vanta-storage`). In `s3.json` replace `CHANGE_ME_KEY` / `CHANGE_ME_SECRET` with your own random values (`openssl rand -hex 20`). Keep the real values only on the VPS.
3. `docker compose up -d`, then create the bucket: `echo "s3.bucket.create -name vanta" | docker compose exec -T seaweedfs weed shell`.
4. `cp vantaseal.caddy ~/edge/sites/`, then in `~/edge`: `docker compose exec caddy caddy validate --config /etc/caddy/Caddyfile` and, if valid, `docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile`. A bad config is refused and the other sites keep running.

S3 requests are signed (SigV4), so the secret key itself never travels; HTTPS keeps the video data private.

RabbitMQ (management UI http://localhost:15672, login `vanta` / `vanta_dev`) starts with the rest. The queues `ingest`, `forensic`, `api.events` and `dead-letter` are created from `infra/rabbitmq/definitions.json`.

## Running it

```powershell
docker compose up -d --build
```

(`start.cmd` does the same.) It builds the images that changed and replaces their containers, so after a code change the old API or worker is never left running next to the new one. The API applies pending migrations when it starts.

| What | Where |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:3001 (interactive docs: http://localhost:3001/docs) |
| Grafana (logs) | http://localhost:3000, no login |
| Alloy (the log pipeline) | http://localhost:12345 |
| RabbitMQ | http://localhost:15672 |
| pgAdmin | http://localhost:5050 |

The browser only talks to the web app: nginx serves the built React app and forwards anything under `/api` to the API (`web/nginx.conf`), so there is no CORS setup.

To work on the web app with instant reloads, stop its container and use Vite, which forwards `/api` the same way (`web/vite.config.ts`, `API_PROXY_TARGET` in `web/.env`):

```powershell
docker compose stop web
cd web
npm install
npm run dev
```

## Logs (Grafana, Loki, Alloy)

- **Containers** write their logs to stdout; Docker keeps them.
- **Alloy** (`infra/alloy/config.alloy`) asks Docker for this project's containers, reads their logs and labels each line with its compose service (`api`, `ingest`, `forensic`, `web`, `postgres`, ...).
- **Loki** (`infra/loki/config.yaml`) stores the lines for a week.
- **Grafana** opens on the provisioned "Vanta Learn" dashboard (`infra/grafana/`): log volume per service, errors and warnings, RabbitMQ messages per type, API responses by status, upload and investigation times, verdicts, who did what, what each investigation read, and the lines themselves.

The API and the workers log one JSON object per line (`logs.py`): `level`, `logger`, `msg` and fields such as `video_id`, `case_id`, `type` (the RabbitMQ message) or `timings`. Alloy turns `level` into a label. Every message published or handled through RabbitMQ is logged with its video or case id (`bus.py`; progress messages only at DEBUG), so typing an id into the dashboard's Search box shows one upload or investigation going through the API, RabbitMQ and the worker.

What is logged, so a question about the past can be answered later:

- **Who did what** (`logger="audit"`, API): sign-ins (failed ones as warnings, with the e-mail tried), sign-ups, password and profile changes; accounts, courses, invitation codes, enrollments (with the student's code index), videos and cases created, changed or deleted; the first time each person streams a lecture (from then on they are a possible source of a leak); and refusals: a forbidden request, a session token the API did not sign, a removed student trying to stream, a wrong invitation code, a full course. `user_id` is always who acted; people are logged by id, not by name or e-mail.
- **Jobs**: each upload and investigation, stage by stage. `video ready` (ingest) gives the segments made, their length, the watermark settings and whether a redelivered job only reused stored work. `case analysed` (forensic) gives what Modal read in the leak: the seconds read, how many video and audio windows passed the checksum, and the tag vote (the best video tag, its votes, and the votes it needed to count as a watermark). `case decided` (API) gives the verdict and everything it rests on: the reason, the tag and lecture, how many people were compared, the best match by id, its posterior, how many observed positions agreed with its code and told it apart from the runner-up, and the clock fit. The detection numbers are also kept with the case's verdict in the database, where they outlive the week Loki keeps.
- **Failures**: a failed job (warning, with the error), a route that crashed (error, with method, path and traceback; the client gets `{"error"}` like any other error), files that could not be deleted.

Levels: INFO for a change that happened, WARNING for something refused or failed that may matter, ERROR for a bug or a broken dependency. In Grafana's Explore, for example:

```
{service=~"api|ingest"} | json | video_id="<id>"
{service="api"} | json | logger="audit" | user_id="<id>"
{service=~"forensic|api"} | json | case_id="<id>"
{service="forensic"} | json | msg="case analysed" | line_format "{{.case_id}} video {{.detection_video_valid}}/{{.detection_video_windows}} valid, {{.detection_vote_votes}} of {{.detection_vote_needed}} votes"
```

`docker compose logs -f api ingest forensic` shows the same lines in a terminal.

## Dev accounts

Created by `uv run python seed.py` (in `services/api`). Local development only.

| Name | Email | Password | Role |
|---|---|---|---|
| Ada Admin | admin@vanta.local | password | admin |
| Theo Teacher | teacher@vanta.local | password | teacher |
| Sam Student | student1@vanta.local | password | student |
| Stella Student | student2@vanta.local | password | student |

To simulate a leak, let an account watch a lecture, then record it as that account (needs ffmpeg):
`.\scripts\record-leak.ps1 -Email student1@vanta.local -Course "<course title>" -Video "<lecture title>"`,
and upload the file under Investigations.

pgAdmin is at http://localhost:5050 (`admin@example.com` / `admin_dev`). To connect it to the database, use host `postgres` (the service name, not `localhost`), port `5432`, database `vanta`, user `vanta`, password `vanta_dev`.

## How authentication works

1. `POST /login` checks the password against the bcrypt hash in Postgres, signs a JWT that lasts one hour, and sets it in an `httpOnly`, `SameSite=Lax` cookie (`vanta_session`). JavaScript on the page can never read it.
2. The browser sends the cookie on every same-origin request by itself. The Vite proxy keeps the API same-origin during development.
3. On page load the web app calls `GET /me` to learn whether a session exists (`web/src/lib/auth.tsx`). `POST /logout` clears the cookie.
4. `current_user` (`services/api/auth.py`) verifies the signature and expiry. `require_role("admin")` checks the role claim. The server is the only real enforcement.
5. The UI hides what a role may not use (`web/src/config/nav.ts`, `RoleRoute`), which is only a convenience. A 401 response clears the session in the UI and returns the user to the login page.

## Useful commands

| Where | Command | What it does |
|---|---|---|
| root | `docker compose up -d --build` | Start everything, rebuilding what changed |
| root | `docker compose logs -f api ingest forensic` | Follow the app's logs |
| `services/api` | `..\..\.venv\Scripts\alembic revision --autogenerate -m "..."` | Write a new migration after editing `models.py` (the container applies it when it starts) |
| root | `docker compose exec api python seed.py` | Insert the dev users (safe to run twice) |
| root | `docker compose down` | Stop the containers (data is kept in volumes) |
| `services/api` | `uv run ruff check .` | Lint |
| `services/api` | `uv run pytest` | Permission tests (every endpoint as each role, needs Postgres from Compose) and watermark tests (header, clock fit, codes, verdict) |
| `web` | `npx tsc -b` | Type-check |
| `web` | `npm run lint` | Lint |

## Known limits (proof of concept)

- The session cookie is not marked `Secure` outside production, and there is no CSRF token beyond `SameSite=Lax`.
- The sidebar layout is desktop-first.
- The automated tests (`services/api/tests/`) cover the API's permissions and the watermark logic (header, clock fit, codes, verdict). There are no web app or end-to-end tests, and embedding and detection on the GPU are checked by hand: an upload and a leak case after each Modal deploy.
- Files live in an S3 bucket (SeaweedFS) behind `services/api/storage.py`; there is no reverse proxy in the repo (Caddy for the VPS is described, not configured), and the dev key and secret are in git.
- The API plays the catalog role; there is no separate catalog service and no realtime/SSE service (the page polls).
- Logs only: no metrics (Prometheus) or traces, and no alerting in Grafana. Grafana opens without a login, which is fine only on a local machine.
- The on-screen code is drawn by the browser, so a determined viewer can remove it (see *The on-screen code*); burning it into the video per viewer is future work.
- Forensics: any failure marks the case `failed` (no retry); the verdict is only as good as the leak (very short or heavily damaged recordings give `INCONCLUSIVE`).
- Future work (production version of playback): Caddy `forward_auth` to the API plus a CDN edge in front of the segments, instead of the API streaming every segment itself.
- Worker: Modal is the only processing backend (no local CPU/torch path). Any processing error marks the video `failed` (no retry); there is no outbox, backoff or cleanup of old files in the bucket.
