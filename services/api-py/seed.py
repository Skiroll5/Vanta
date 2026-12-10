"""Creates the demo users (password: 'password'). Safe to run twice. Run: uv run python seed.py"""
import asyncio

import bcrypt
from sqlalchemy.dialects.postgresql import insert

from db import Session, engine
from models import User


async def main():
    password_hash = bcrypt.hashpw(b"password", bcrypt.gensalt(10)).decode()
    users = [
        {"email": f"{name}@vanta.local", "password_hash": password_hash, "role": role}
        for name, role in [("admin", "admin"), ("teacher", "teacher"),
                           ("student1", "student"), ("student2", "student")]
    ]
    async with Session() as db:
        await db.execute(insert(User).values(users).on_conflict_do_nothing())
        await db.commit()
    await engine.dispose()
    print("seeded")


asyncio.run(main())
