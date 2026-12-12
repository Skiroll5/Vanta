"""Login, register, logout, the profile (/me), and the dependencies that protect the other routes."""
import asyncio
from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import UUID

import bcrypt
import jwt
from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import insert, select, update
from sqlalchemy.exc import IntegrityError

from config import JWT_SECRET, SESSION_COOKIE
from db import DB
from logs import audit
from models import User
from schemas import LoginBody, PasswordBody, ProfileBody, RegisterBody

router = APIRouter()


@router.post("/login")
async def login(body: LoginBody, response: Response, db: DB):
    user = await db.scalar(select(User).where(User.email == body.email))
    # bcrypt is slow on purpose (that is what makes stolen hashes hard to crack),
    # so it runs in a thread instead of blocking the event loop.
    valid = user and await asyncio.to_thread(
        bcrypt.checkpw, body.password.encode(), user.password_hash.encode()
    )
    if not valid:  # the e-mail is logged, to see someone trying many passwords (or many accounts)
        audit.warning("sign-in failed", extra={"email": body.email, "known_email": user is not None})
        raise HTTPException(401, "Invalid email or password")

    sign_in(response, user)
    audit.info("signed in", extra={"user_id": user.id, "role": user.role})
    return {"user": public(user)}


def public(user) -> dict:
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role}


def sign_in(response: Response, user):
    """Signs the JWT and sets it as the session cookie (used by login and register)."""
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": str(user.id), "email": user.email, "role": user.role,
         "iat": now, "exp": now + timedelta(hours=1)},
        JWT_SECRET,
        algorithm="HS256",
    )
    # httpOnly: JavaScript in the page cannot read the token. SameSite=Lax: other sites cannot send it.
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax", max_age=3600)


async def hash_password(password: str) -> str:
    return (await asyncio.to_thread(bcrypt.hashpw, password.encode(), bcrypt.gensalt(10))).decode()


@router.post("/register", status_code=201)
async def register(body: RegisterBody, response: Response, db: DB):
    """Anyone can sign up, but only as a student: teachers and admins are made by an admin."""
    try:
        user = await db.scalar(
            insert(User).values(name=body.name, email=body.email, role="student",
                                password_hash=await hash_password(body.password)).returning(User)
        )
        await db.commit()
    except IntegrityError:  # the email column is unique
        raise HTTPException(409, "An account with this email already exists") from None
    audit.info("registered", extra={"user_id": user.id, "role": user.role})
    sign_in(response, user)
    return {"user": public(user)}


@router.post("/logout", status_code=204)
async def logout():
    response = Response(status_code=204)
    response.delete_cookie(SESSION_COOKIE)
    return response


async def current_user(vanta_session: str | None = Cookie(None)) -> dict:
    """Dependency: the signed-in user from the cookie, or 401."""
    if not vanta_session:
        raise HTTPException(401, "Not signed in")
    try:
        claims = jwt.decode(vanta_session, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:  # normal: sessions last an hour
        raise HTTPException(401, "Invalid or expired token") from None
    except jwt.PyJWTError as error:  # not normal: a token this API did not sign, or one that was changed
        audit.warning("invalid session token", extra={"reason": str(error)})
        raise HTTPException(401, "Invalid or expired token") from None
    return {"id": UUID(claims["sub"]), "email": claims["email"], "role": claims["role"]}


CurrentUser = Annotated[dict, Depends(current_user)]


def require_role(*roles: str):
    """Dependency factory: 403 unless the user has one of the roles."""

    def check(user: CurrentUser, request: Request):
        if user["role"] not in roles:
            audit.warning("forbidden", extra={"user_id": user["id"], "role": user["role"], "needed": roles,
                                              "method": request.method, "path": request.url.path})
            raise HTTPException(403, "Forbidden")

    return Depends(check)


async def find_me(db, user: dict) -> User:
    """The signed-in user's row (so a changed name shows), or 401 if the account was deleted."""
    row = await db.get(User, user["id"])
    if not row:
        raise HTTPException(401, "Not signed in")
    return row


@router.get("/me")
async def me(user: CurrentUser, db: DB):
    return {"user": public(await find_me(db, user))}


@router.patch("/me")
async def update_me(body: ProfileBody, user: CurrentUser, db: DB):
    await find_me(db, user)
    row = await db.scalar(update(User).where(User.id == user["id"]).values(name=body.name).returning(User))
    await db.commit()
    audit.info("profile updated", extra={"user_id": user["id"]})
    return {"user": public(row)}


@router.post("/me/password", status_code=204)
async def change_password(body: PasswordBody, user: CurrentUser, db: DB):
    row = await find_me(db, user)
    same = await asyncio.to_thread(bcrypt.checkpw, body.current_password.encode(), row.password_hash.encode())
    if not same:
        audit.warning("password change refused",
                      extra={"user_id": user["id"], "reason": "wrong current password"})
        raise HTTPException(400, "Current password is incorrect")
    row.password_hash = await hash_password(body.new_password)
    await db.commit()
    audit.info("password changed", extra={"user_id": user["id"]})
    return Response(status_code=204)
