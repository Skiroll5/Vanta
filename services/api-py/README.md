# VANTA API (FastAPI)

The only API of VANTA: auth, courses, video upload, playback (it picks each viewer's A/B segments) and
forensic cases (it decides who leaked from what Modal measured).

## Run

```
cp .env.example .env        # then fill in DATABASE_URL, JWT_SECRET and WATERMARK_SEED
uv sync
uv run uvicorn main:app --reload --port 3001
```

The web app reaches it through the Vite proxy (`/api` → `http://localhost:3001`).
Interactive docs: http://localhost:3001/docs

## Database

The schema is managed with Alembic (`alembic/versions/`).

- Fresh database: `uv run alembic upgrade head`, then `uv run python seed.py` for the demo users.
- After changing `models.py`: `uv run alembic revision --autogenerate -m "what changed"`.

## Files

- `main.py` app, startup (RabbitMQ consumer), error format, routers
- `auth.py` login/logout/me and the `current_user` / `require_role` dependencies
- `routes/` courses, videos (upload), playback (playlist and segments), cases (leaks), users
- `schemas.py` request bodies and their messages; `models.py` tables; `db.py` session
- `codebook.py` the per-person watermark codes; `verdict.py` the rule that names (or doesn't name) a leaker
- `bus.py` RabbitMQ; `storage.py` S3; `video_events.py` and `case_events.py` apply worker events to the database
