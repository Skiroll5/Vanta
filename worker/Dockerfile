FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /bin/uv
WORKDIR /app
# PYTHONUNBUFFERED: log lines reach `docker logs` (and so Loki) at once, not when a buffer fills
ENV PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH"

# Dependencies first, from the lock file: this layer is rebuilt only when they change, not on every code edit
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
COPY . .

# One image for both workers: docker-compose.yml runs it as `python ingest.py` and `python forensic.py`
CMD ["python", "ingest.py"]
