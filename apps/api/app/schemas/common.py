from decimal import Decimal
from typing import Annotated, Generic, TypeVar

from pydantic import BaseModel, Field, PlainSerializer

T = TypeVar("T")

# Money is sent and received as a string with exactly two decimals, for example "2500.00".
Money = Annotated[
    Decimal,
    Field(max_digits=12, decimal_places=2, ge=0, le=Decimal("9999999.99")),
    PlainSerializer(lambda d: f"{d:.2f}", return_type=str, when_used="json"),
]


class Paginated(BaseModel, Generic[T]):
    """The list envelope used by every list endpoint: {items, total, page, limit}."""

    items: list[T]
    total: int
    page: int
    limit: int