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
from routes import cases, courses, playback, sessions, users, videos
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


@app.middleware("http")
async def log_crashes(request: Request, call_next):
    """A bug in a route: log it with the request it happened in (uvicorn's own line would not say which),
    and answer with the same {"error"} shape as every other error."""
    try:
        return await call_next(request)
    except Exception:
        log.exception("request failed", extra={"method": request.method, "path": request.url.path})
        return JSONResponse({"error": "Something went wrong on the server"}, status_code=500)


# The web app reads errors as {"error": "<message>"}, so every error uses that shape.
@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    message = exc.errors()[0]["msg"].removeprefix("Value error, ")
    return JSONResponse({"error": message}, status_code=400)  # 400, not FastAPI's default 422


@app.get("/health", tags=["health"])
async def health():
    return {"status": "ok"}


# tags group the endpoints in the Swagger docs (/docs)
app.include_router(auth.router, tags=["auth"])
app.include_router(users.router, tags=["users"])
app.include_router(courses.router, prefix="/courses", tags=["courses"])
app.include_router(videos.router, prefix="/courses", tags=["videos"])
app.include_router(videos.lecture_router, tags=["videos"])
app.include_router(cases.router, prefix="/courses", tags=["cases"])
app.include_router(cases.all_router, tags=["cases"])
app.include_router(playback.router, tags=["playback"])
app.include_router(sessions.router, tags=["viewing sessions"])
