from dataclasses import dataclass

from fastapi import Query


@dataclass
class PageParams:
    page: int
    limit: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.limit


def page_params(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)) -> PageParams:
    """Standard ?page=&limit= parameters (limit 1 to 100, default 20). Use with Depends(page_params)."""
    return PageParams(page=page, limit=limit)