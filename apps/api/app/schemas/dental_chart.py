from datetime import datetime
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from app.dental import fdi
from app.models.dental_chart import ToothCondition


def _blank_to_none(value):
    return (value.strip() or None) if isinstance(value, str) else value


class ChartEntryCreate(BaseModel):
    tooth_number: int
    surface: str | None = None
    condition: ToothCondition
    notes: str | None = Field(default=None, max_length=5000)
    tooth_case_id: UUID | None = None
    recorded_at: AwareDatetime | None = None  # lets a dentist backdate a historic finding

    _blank = field_validator("notes", mode="before")(_blank_to_none)

    @field_validator("tooth_number")
    @classmethod
    def _tooth(cls, value):
        if not fdi.is_valid_tooth_number(value):
            raise ValueError("Use a valid FDI tooth number, for example 36")
        return value

    @field_validator("surface")
    @classmethod
    def _surface(cls, value, info):
        tooth = info.data.get("tooth_number")
        if value is None or tooth is None:
            return None
        try:
            return fdi.normalize_surfaces(tooth, value)
        except fdi.FdiError as exc:
            raise ValueError(str(exc))


class RecordedBy(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    first_name: str
    last_name: str


class ChartEntryOut(BaseModel):
    id: UUID
    tooth_number: int
    surface: str | None = None
    condition: ToothCondition
    notes: str | None = None
    recorded_by: RecordedBy
    recorded_at: datetime
    tooth_case_id: UUID | None = None


class ToothState(BaseModel):
    """One row per FDI tooth, always 32 of them. condition is null for an untouched tooth."""

    tooth_number: int
    mesh_id: str
    condition: ToothCondition | None = None
    surface: str | None = None
    recorded_at: datetime | None = None


class ChartOut(BaseModel):
    teeth: list[ToothState]