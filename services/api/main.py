import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

import auth
import logs
from bus import consume
from case_events import handle_case_event
from routes import cases, courses, playback, users, videos
from video_events import handle_video_event

logs.setup()  # JSON lines on stdout, uvicorn's own lines included (logs.py)
log = logging.getLogger("api")


async def handle_event(message: dict):
    """api.events carries video.* and case.* events; each handler ignores the kinds that are not its own."""
    await handle_video_event(message)
    await handle_case_event(message)


async def run_consumer():
    try:
        await consume("api.events", handle_event)
    except Exception:
        log.exception("RabbitMQ consumer not started")  # the API still works without it


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Runs once at startup (before yield) and once at shutdown (after it)."""
    consumer = asyncio.create_task(run_consumer())
    yield
    consumer.cancel()


app = FastAPI(lifespan=lifespan)


# The web app reads errors as {"error": "<message>"}, so every error uses that shape.
@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    message = exc.errors()[0]["msg"].removeprefix("Value error, ")
    return JSONResponse({"error": message}, status_code=400)  # 400, not FastAPI's default 422


@app.get("/health")
async def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(courses.router, prefix="/courses")
app.include_router(videos.router, prefix="/courses")
app.include_router(videos.lecture_router)
app.include_router(cases.router, prefix="/courses")
app.include_router(cases.all_router)
app.include_router(playback.router)
