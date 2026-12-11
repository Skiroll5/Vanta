"""Alembic setup: connects with the same async URL as the app and compares against our models."""
import asyncio

from sqlalchemy.ext.asyncio import create_async_engine

from alembic import context
from config import DATABASE_URL
from models import Base


def run_migrations(connection):
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


async def main():
    engine = create_async_engine(DATABASE_URL)
    async with engine.connect() as connection:
        await connection.run_sync(run_migrations)
    await engine.dispose()


asyncio.run(main())
