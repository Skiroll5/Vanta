"""Settings from the environment (.env in development)."""
import os
import re

from dotenv import load_dotenv

load_dotenv()

JWT_SECRET = os.environ["JWT_SECRET"]  # same secret as the Express API, so both accept the same cookie
SESSION_COOKIE = "vanta_session"

# SQLAlchemy needs to be told which driver to use: asyncpg is the async one for Postgres.
DATABASE_URL = re.sub(r"^postgres(ql)?://", "postgresql+asyncpg://", os.environ["DATABASE_URL"])

RABBITMQ_URL = os.environ.get("RABBITMQ_URL", "amqp://vanta:vanta_dev@localhost:5672/")

S3_ENDPOINT = os.environ.get("S3_ENDPOINT", "http://localhost:8333")
S3_ACCESS_KEY = os.environ.get("S3_ACCESS_KEY", "")
S3_SECRET_KEY = os.environ.get("S3_SECRET_KEY", "")
S3_BUCKET = os.environ.get("S3_BUCKET", "vanta")

WATERMARK_SEED = os.environ["WATERMARK_SEED"]  # only the API knows it (see codebook.py)
DEMO_HUD = os.environ.get("DEMO_HUD", "false") == "true"
