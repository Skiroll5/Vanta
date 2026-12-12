"""Test setup: a fresh database `vanta_test` on the Compose Postgres, a few people and a course in it,
and a client whose every request is rolled back afterwards, so no test changes what the next one sees.

Needs Postgres from docker-compose.yml on localhost:5432. RabbitMQ and the bucket are not used."""
import os
import subprocess
import sys
from types import SimpleNamespace

ADMIN_URL = "postgresql://vanta:vanta_dev@localhost:5432/vanta"  # to create and drop vanta_test
# Set before config is imported, so the app itself uses vanta_test
os.environ["DATABASE_URL"] = "postgres://vanta:vanta_dev@localhost:5432/vanta_test"
os.environ.setdefault("JWT_SECRET", "test-secret-at-least-32-bytes-long")
os.environ.setdefault("WATERMARK_SEED", "test-seed-at-least-32-bytes-long")

import asyncpg  # noqa: E402
import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi import Response  # noqa: E402
from sqlalchemy import insert  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession  # noqa: E402

import db  # noqa: E402
from auth import sign_in  # noqa: E402
from main import app  # noqa: E402
from models import Course, Enrollment, User, Video, ViewingSession  # noqa: E402
from routes import courses, playback, videos  # noqa: E402

# Who calls the API in the tests. "outsider" is a student who is not in the course.
PEOPLE = {
    "admin": "admin", "teacher": "teacher", "other_teacher": "teacher",
    "student": "student", "outsider": "student",
}


@pytest.fixture(scope="session")
async def data():
    """Creates vanta_test from the migrations, then adds the people, a course and two lectures."""
    conn = await asyncpg.connect(ADMIN_URL)
    await conn.execute("DROP DATABASE IF EXISTS vanta_test WITH (FORCE)")
    await conn.execute("CREATE DATABASE vanta_test")
    await conn.close()
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True, capture_output=True)

    ids = {}
    async with db.Session() as session:
        for name, role in PEOPLE.items():
            ids[name] = await session.scalar(insert(User).values(
                name=name, email=f"{name}@test.local", role=role, password_hash="-").returning(User.id))
        ids["course"] = await session.scalar(insert(Course).values(
            title="Course", teacher_id=ids["teacher"], invite_code="TESTCDE2", next_code_index=2,
        ).returning(Course.id))
        await session.execute(insert(Enrollment).values(
            course_id=ids["course"], student_id=ids["student"], code_index=1))
        ids["ready"] = await session.scalar(insert(Video).values(
            course_id=ids["course"], title="Ready lecture", raw_key="raw/ready.mp4", status="ready",
            segments=[[0, 2.0], [2, 2.0]]).returning(Video.id))
        ids["processing"] = await session.scalar(insert(Video).values(
            course_id=ids["course"], title="Processing lecture", raw_key="raw/processing.mp4",
            status="processing").returning(Video.id))
        # the student's on-screen code for the ready lecture (routes/sessions.py)
        await session.execute(insert(ViewingSession).values(
            code="TESTVW2", user_id=ids["student"], video_id=ids["ready"]))
        await session.commit()
    yield ids
    await db.engine.dispose()


def session_cookie(user_id, role) -> dict:
    """The same session cookie /login sets for this person (auth.sign_in signs it)."""
    response = Response()
    sign_in(response, SimpleNamespace(id=user_id, email=f"{role}@test.local", role=role))
    return {"Cookie": response.headers["set-cookie"].split(";")[0]}


@pytest.fixture
async def call(data, monkeypatch):
    """call(who, method, path, json=None, token=None) -> the response. who is a key of PEOPLE, or "anon"
    for no cookie; token replaces the person's cookie with one the test made.

    Everything the request writes happens inside a transaction that is rolled back at the end of the test
    (the app's commits only end savepoints), so a DELETE in one test does not affect the others."""
    monkeypatch.setattr(courses, "delete_in_background", lambda prefixes: None)  # no bucket in the tests
    monkeypatch.setattr(videos, "delete_in_background", lambda prefixes: None)
    playback.allowed.clear()  # the 60 s access cache must not carry over between tests

    async with db.engine.connect() as conn:
        transaction = await conn.begin()
        session = AsyncSession(bind=conn, expire_on_commit=False, join_transaction_mode="create_savepoint")

        async def test_db():
            yield session

        app.dependency_overrides[db.get_db] = test_db
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:

            async def request(who, method, path, json=None, token=None):
                if token:  # a session cookie made by the test itself
                    headers = {"Cookie": f"vanta_session={token}"}
                else:
                    headers = {} if who == "anon" else session_cookie(data[who], PEOPLE[who])
                return await client.request(method, path, json=json, headers=headers)

            yield request
        app.dependency_overrides.clear()
        await session.close()
        await transaction.rollback()
