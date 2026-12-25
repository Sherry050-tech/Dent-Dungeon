from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel

from app.dental import fdi
from app.models.patient_image import ImageType


class ImageOut(BaseModel):
    id: UUID
    patient_id: UUID
    tooth_case_id: UUID | None = None
    image_type: ImageType
    teeth: list[int] = []
    taken_at: date | None = None
    notes: str | None = None
    created_at: datetime


class ImageUpdate(BaseModel):
    image_type: ImageType | None = None
    tooth_case_id: UUID | None = None
    taken_at: date | None = None
    notes: str | None = None


def parse_tooth_numbers(raw: str | None) -> list[int]:
    """Form fields arrive as a comma-separated string, e.g. "36,37"."""
    if not raw:
        return []
    numbers = []
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        try:
            n = int(part)
        except ValueError:
            raise ValueError(f"'{part}' is not a tooth number")
        if not fdi.is_valid_tooth_number(n):
            raise ValueError(f"{n} is not a valid FDI tooth number")
        numbers.append(n)
    return numbers