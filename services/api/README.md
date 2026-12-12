# VANTA API (FastAPI)

The only API of VANTA: auth, courses, video upload, playback (it picks each viewer's A/B segments) and
forensic cases (it decides who leaked from what Modal measured).

## Run

```
cp .env.example .env        # then fill in DATABASE_URL, JWT_SECRET and WATERMARK_SEED
docker compose up -d --build api   # from the repository root; see the Dockerfile
```

The container applies pending migrations, then starts uvicorn on port 3001. The web app reaches it
through nginx in the web container, or the Vite proxy in development (`/api` → `http://localhost:3001`).
Interactive docs: http://localhost:3001/docs

## Database

The schema is managed with Alembic (`alembic/versions/`).

- Fresh database: the container migrates it; then `docker compose exec api python seed.py` for the demo users.
- After changing `models.py`, from this folder with the root venv (Postgres is published on localhost:5432):
  `..\..\.venv\Scripts\alembic revision --autogenerate -m "what changed"`, then rebuild the container.

## Tests

`tests/test_rbac.py` calls every endpoint as an admin, the teacher who owns a course, another teacher, an
enrolled student, a student who is not in the course, and someone not signed in, and checks each status
code (174 checks). It also checks that the course list is filtered per person, that students never see
the invitation code, that a forged or expired session is refused, and that an on-screen code leads back to its viewer.

`tests/test_watermark.py` checks the watermark logic without a GPU or a database: the 16-bit header survives a
round trip and its checksum catches any flipped bit; the clock fit recovers a sped-up or trimmed leak and
does not lock on noise; the tag vote finds a watermark's video tag but not random checksum passes; every course has 127 codes, any two at least 6 apart; and the verdict names the
right person on clean evidence but nobody when too little was observed or the leaker is not on the list.
It imports `core/` from the repo root (`pythonpath` in `pyproject.toml`).

```
uv run pytest
```

The permission tests need only Postgres from `docker-compose.yml` (localhost:5432): `tests/conftest.py` creates a fresh
`vanta_test` database from the migrations on every run, and rolls back whatever each request writes, so the
tests never touch the real data, RabbitMQ or the bucket.

## Files

- `main.py` app, startup (RabbitMQ consumer), error format, routers
- `auth.py` login, register, logout, profile (`/me`) and the `current_user` / `require_role` dependencies
- `routes/` courses, videos (upload), playback (playlist and segments), sessions (on-screen codes), cases (leaks), users
- `schemas.py` request bodies and their messages; `models.py` tables; `db.py` session
- `codebook.py` the per-person watermark codes; `verdict.py` the rule that names (or doesn't name) a leaker
- `bus.py` RabbitMQ; `storage.py` S3; `video_events.py` and `case_events.py` apply worker events to the database
- `logs.py` one JSON object per log line (uvicorn's lines too), which Alloy ships to Loki; the `audit` logger for who did what
- `tests/` the permission and watermark tests (see Tests)

## Endpoints

Errors are `{"error": "message"}`. The session is the `vanta_session` cookie. Roles: A admin, T teacher
(of that course), S student (enrolled).

| Endpoint | Who | What |
|---|---|---|
| `POST /login`, `POST /register`, `POST /logout` | all | sign in; sign up as a student; sign out |
| `GET /me`, `PATCH /me {name}`, `POST /me/password` | signed in | profile, change name, change password |
| `GET /users`, `POST /users`, `PATCH /users/{id}`, `DELETE /users/{id}` | A | user directory |
| `GET /courses`, `GET /courses/{id}` | all | with `teacherName`, `lectureCount`, `studentCount` |
| `POST /courses`, `PATCH /courses/{id}`, `DELETE /courses/{id}` | A, T | create, edit, delete (files too) |
| `POST /courses/join {code}` | S | join with the invitation code (also re-joins) |
| `POST /courses/{id}/invite-code` | A, T | new invitation code |
| `GET/POST /courses/{id}/students`, `DELETE /courses/{id}/enrollments/{studentId}` | A, T | roster; add by email; soft remove |
| `GET /courses/{id}/videos`, `POST /courses/{id}/videos` | members; A, T | list; upload (form: title, description, file) |
| `GET /videos/{id}` | members | one lecture and its course |
| `PATCH/DELETE /courses/{id}/videos/{videoId}` | A, T | edit; delete (409 while processing) |
| `GET /videos/{id}/720p.m3u8`, `GET /media/{id}/720p/{k}.ts` | members | playlist and watermarked segments |
| `GET /cases`, `GET/POST /courses/{id}/cases` | A, T | all cases the caller manages; one course's; open a case |
| `POST /videos/{id}/sessions` | members | a new on-screen code for this viewing session |
| `POST /viewing-sessions/{code}/tampering {reason}` | the session's viewer | the player saw its code hidden or covered |
| `GET /viewing-sessions/{code}` | A, T | whose code it is (staff of that course only) |

Removing a student only sets `enrollments.removed_at`: they lose access but their watermark code stays in
the roster `case_events.decide` searches, so a removed student who leaked can still be identified.
