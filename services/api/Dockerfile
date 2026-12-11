FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /bin/uv
WORKDIR /app
# PYTHONUNBUFFERED: log lines reach `docker logs` (and so Loki) at once, not when a buffer fills
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH"

# Dependencies first, from the lock file: this layer is rebuilt only when they change, not on every code edit
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY . .

EXPOSE 3001
# Migrate, then serve. --forwarded-allow-ips: trust the web container's X-Forwarded-For, so logs show the client
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn main:app --host 0.0.0.0 --port 3001 --forwarded-allow-ips='*'"]
