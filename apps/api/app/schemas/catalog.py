import re
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import Money

_CODE_RE = re.compile(r"[A-Z0-9][A-Z0-9._-]{0,19}")


def normalize_code(value):
    if not isinstance(value, str):
        return value
    code = value.strip().upper()
    if not _CODE_RE.fullmatch(code):
        raise ValueError("Use 1 to 20 letters, numbers, dots, dashes or underscores, for example RCT-M")
    return code


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


def _not_null(value):
    if value is None:
        raise ValueError("This field cannot be empty")
    return value.strip() if isinstance(value, str) else value


class CatalogCreate(BaseModel):
    code: str
    name: str = Field(min_length=2, max_length=150)
    category: str | None = Field(default=None, max_length=80)
    description: str | None = Field(default=None, max_length=2000)
    default_price: Money
    default_duration_min: int | None = Field(default=None, ge=5, le=480)
    is_active: bool = True

    _code = field_validator("code", mode="before")(normalize_code)
    _name = field_validator("name", mode="before")(lambda v: v.strip() if isinstance(v, str) else v)
    _blank = field_validator("category", "description", mode="before")(_blank_to_none)


class CatalogUpdate(BaseModel):
    code: str | None = None
    name: str | None = Field(default=None, min_length=2, max_length=150)
    category: str | None = Field(default=None, max_length=80)
    description: str | None = Field(default=None, max_length=2000)
    default_price: Money | None = None
    default_duration_min: int | None = Field(default=None, ge=5, le=480)
    is_active: bool | None = None

    _not_null = field_validator("code", "name", "default_price", "is_active", mode="before")(_not_null)
    _code = field_validator("code", mode="before")(normalize_code)
    _blank = field_validator("category", "description", mode="before")(_blank_to_none)


class CatalogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    category: str | None = None
    description: str | None = None
    default_price: Money
    default_duration_min: int | None = None
    is_active: bool


class StarterPackResult(BaseModel):
    created: int
    skipped: int