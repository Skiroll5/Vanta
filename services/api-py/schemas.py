"""Request bodies. Pydantic checks them; the messages are the ones the web app shows."""
from typing import Annotated
from uuid import UUID

from fastapi import HTTPException
from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, ValidationError


def required(label, max_len=None, too_long=None, strip=True):
    """Text that must be present: not a string, or empty after trimming, gives '<label> is required'."""

    def check(value):
        if not isinstance(value, str):
            raise ValueError(f"{label} is required")
        if strip:
            value = value.strip()
        if not value:
            raise ValueError(f"{label} is required")
        if max_len and len(value) > max_len:
            raise ValueError(too_long or f"{label} must be at most {max_len} characters")
        return value

    return BeforeValidator(check)


def optional_text(value):
    if not isinstance(value, str):
        raise ValueError("Description must be text")
    if len(value.strip()) > 2000:
        raise ValueError("Description must be at most 2000 characters")
    return value.strip()


def valid_id(value):
    if value is None:
        return None
    try:
        return UUID(str(value))
    except ValueError:
        raise ValueError("teacherId must be a valid id") from None


class Body(BaseModel):
    # Fields default to None and are still validated, so a missing field gives our
    # '<label> is required' message instead of Pydantic's generic 'Field required'.
    model_config = ConfigDict(validate_default=True)


Title = Annotated[str, required("Title", 120)]


class LoginBody(Body):
    email: Annotated[str, required("Email"), AfterValidator(str.lower)] = None
    password: Annotated[str, required("Password", strip=False)] = None


class CreateCourseBody(Body):
    title: Title = None
    description: Annotated[str, BeforeValidator(optional_text)] = ""
    teacher_id: Annotated[UUID | None, BeforeValidator(valid_id)] = Field(None, alias="teacherId")


class JoinBody(Body):
    code: Annotated[str, required("Invitation code", 32, "Invitation code is too long")] = None


class VideoForm(Body):
    title: Title = None


def parse(model, **data):
    """Validates data by hand (used for form fields); a problem becomes a 400 with the first message."""
    try:
        return model(**data)
    except ValidationError as err:
        raise HTTPException(400, err.errors()[0]["msg"].removeprefix("Value error, ")) from None
