from fastapi import APIRouter, Depends
from sqlalchemy import select

from auth import current_user, require_role
from db import DB
from models import User, camel

router = APIRouter()


@router.get("/users", dependencies=[Depends(current_user), require_role("admin")])
async def list_users(db: DB):
    rows = await db.execute(select(User.id, User.email, User.role, User.created_at))
    return {"users": [camel(r) for r in rows.mappings()]}
