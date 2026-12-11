"""Creates the demo users (password: 'password'). Safe to run twice. Run: uv run python seed.py"""
import asyncio

import bcrypt
from sqlalchemy import func, update
from sqlalchemy.dialects.postgresql import insert

from db import Session, engine
from models import User

DEMO = [  # (local part of the e-mail, role, name)
    ("admin", "admin", "Ada Admin"),
    ("teacher", "teacher", "Theo Teacher"),
    ("student1", "student", "Sam Student"),
    ("student2", "student", "Stella Student"),
]


async def main():
    password_hash = bcrypt.hashpw(b"password", bcrypt.gensalt(10)).decode()
    users = [
        {"email": f"{local}@vanta.local", "password_hash": password_hash, "role": role, "name": name}
        for local, role, name in DEMO
    ]
    # the migration named existing users after their e-mail ("Student1"); give the demo users real names
    default_name = func.initcap(func.split_part(User.email, "@", 1))
    async with Session() as db:
        await db.execute(insert(User).values(users).on_conflict_do_nothing())
        for user in users:
            await db.execute(update(User).where(User.email == user["email"], User.name == default_name)
                             .values(name=user["name"]))
        await db.commit()
    await engine.dispose()
    print("seeded")


asyncio.run(main())
