# VANTA API (FastAPI)

Same routes, JSON and cookie as the Express API in `services/api`, written in Python.

## Run

```
cp .env.example .env        # then fill in DATABASE_URL and JWT_SECRET (same JWT_SECRET as Express)
uv sync
uv run uvicorn main:app --reload --port 3002   # 3002 while Express keeps 3001
```

Point the web app at it with `API_PROXY_TARGET=http://localhost:3002`.
Interactive docs: http://localhost:3002/docs

## Database

The schema is managed with Alembic (`alembic/versions/0001_baseline.py` is the current schema).

- Fresh database: `uv run alembic upgrade head`, then `uv run python seed.py` for the demo users.
- Database already created by the Express API's Drizzle migrations: `uv run alembic stamp head`
  (marks it as up to date without touching any data).
- After changing `models.py`: `uv run alembic revision --autogenerate -m "what changed"`.

## Files

- `main.py` app, startup (RabbitMQ consumer), error format, routers
- `auth.py` login/logout/me and the `current_user` / `require_role` dependencies
- `routes/` courses, videos, users
- `schemas.py` request bodies and their messages; `models.py` tables; `db.py` session
- `bus.py` RabbitMQ; `storage.py` S3; `video_events.py` applies worker events to the database
