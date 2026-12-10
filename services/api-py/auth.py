"""Login, logout, /me, and the dependencies that protect the other routes."""
import asyncio
from datetime import datetime, timedelta, timezone
from typing import Annotated
from uuid import UUID

import bcrypt
import jwt
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from sqlalchemy import select

from config import JWT_SECRET, SESSION_COOKIE
from db import DB
from models import User
from schemas import LoginBody

router = APIRouter()


@router.post("/login")
async def login(body: LoginBody, response: Response, db: DB):
    user = await db.scalar(select(User).where(User.email == body.email))
    # bcrypt is slow on purpose (that is what makes stolen hashes hard to crack),
    # so it runs in a thread instead of blocking the event loop.
    valid = user and await asyncio.to_thread(
        bcrypt.checkpw, body.password.encode(), user.password_hash.encode()
    )
    if not valid:
        raise HTTPException(401, "Invalid email or password")

    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": str(user.id), "email": user.email, "role": user.role,
         "iat": now, "exp": now + timedelta(hours=1)},
        JWT_SECRET,
        algorithm="HS256",
    )
    # httpOnly: JavaScript in the page cannot read the token. SameSite=Lax: other sites cannot send it.
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax", max_age=3600)
    return {"user": {"id": user.id, "email": user.email, "role": user.role}}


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
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token") from None
    return {"id": UUID(claims["sub"]), "email": claims["email"], "role": claims["role"]}


CurrentUser = Annotated[dict, Depends(current_user)]


def require_role(*roles: str):
    """Dependency factory: 403 unless the user has one of the roles."""

    def check(user: CurrentUser):
        if user["role"] not in roles:
            raise HTTPException(403, "Forbidden")

    return Depends(check)


@router.get("/me")
async def me(user: CurrentUser):
    return {"user": user}
