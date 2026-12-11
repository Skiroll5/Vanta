"""One async engine for the whole app; each request gets its own session."""
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from config import DATABASE_URL

engine = create_async_engine(DATABASE_URL)
Session = async_sessionmaker(engine, expire_on_commit=False)


async def get_db():
    """FastAPI dependency: opens a session for the request and closes it afterwards."""
    async with Session() as session:
        yield session


DB = Annotated[AsyncSession, Depends(get_db)]  # handlers just write `db: DB`
