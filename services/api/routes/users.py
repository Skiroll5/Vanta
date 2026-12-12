"""User accounts, managed by admins."""
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import delete, insert, select, update
from sqlalchemy.exc import IntegrityError

from auth import CurrentUser, current_user, hash_password, public, require_role
from db import DB
from logs import audit
from models import Case, Course, User, camel
from routes.courses import to_uuid
from schemas import CreateUserBody, UpdateUserBody

# Everything here is for admins.
router = APIRouter(dependencies=[Depends(current_user), require_role("admin")])

DUPLICATE = HTTPException(409, "An account with this email already exists")
NOT_FOUND = HTTPException(404, "User not found")


@router.get("/users")
async def list_users(db: DB):
    rows = await db.execute(
        select(User.id, User.name, User.email, User.role, User.created_at).order_by(User.created_at))
    return {"users": [camel(r) for r in rows.mappings()]}


@router.post("/users", status_code=201)
async def create_user(body: CreateUserBody, me: CurrentUser, db: DB):
    try:
        user = await db.scalar(
            insert(User).values(name=body.name, email=body.email, role=body.role,
                                password_hash=await hash_password(body.password)).returning(User)
        )
        await db.commit()
    except IntegrityError:
        raise DUPLICATE from None
    audit.info("user created", extra={"user_id": me["id"], "target_user_id": user.id, "role": user.role})
    return {"user": camel({**public(user), "created_at": user.created_at})}


@router.patch("/users/{id}")
async def update_user(id: str, body: UpdateUserBody, me: CurrentUser, db: DB):
    user_id = to_uuid(id)
    # only the fields that were sent change
    changes = {k: getattr(body, k) for k in body.model_fields_set}
    if not changes:
        raise HTTPException(400, "Nothing to change")
    if user_id == me["id"] and "role" in changes and changes["role"] != me["role"]:
        raise HTTPException(400, "You cannot change your own role")  # an admin must not lock themselves out
    try:
        user = user_id and await db.scalar(
            update(User).where(User.id == user_id).values(**changes).returning(User))
        await db.commit()
    except IntegrityError:
        raise DUPLICATE from None
    if not user:
        raise NOT_FOUND
    # which fields changed (not their values: a password stays out of the logs), and the role if it changed
    audit.info("user updated", extra={"user_id": me["id"], "target_user_id": user.id,
                                      "fields": sorted(changes), "role": user.role})
    return {"user": camel({**public(user), "created_at": user.created_at})}


@router.delete("/users/{id}", status_code=204)
async def delete_user(id: str, me: CurrentUser, db: DB):
    user_id = to_uuid(id)
    if user_id == me["id"]:
        raise HTTPException(400, "You cannot delete yourself")
    if not user_id or not await db.get(User, user_id):
        raise NOT_FOUND
    # courses.teacher_id and cases.created_by have no cascade, so check them to give a clear message
    if await db.scalar(select(Course.id).where(Course.teacher_id == user_id).limit(1)):
        raise HTTPException(409, "This user still owns courses")
    if await db.scalar(select(Case.id).where(Case.created_by == user_id).limit(1)):
        raise HTTPException(409, "This user opened investigations")
    await db.execute(delete(User).where(User.id == user_id))  # enrollments and views cascade
    await db.commit()
    audit.info("user deleted", extra={"user_id": me["id"], "target_user_id": user_id})
    return Response(status_code=204)
