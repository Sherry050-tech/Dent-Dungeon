"""FastAPI application entry point."""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.appointments import router as appointments_router
from app.api.routes.audit_logs import router as audit_router
from app.api.routes.auth import router as auth_router
from app.api.routes.catalog import router as catalog_router
from app.api.routes.dashboard import router as dashboard_router
from app.api.routes.health import router as health_router
from app.api.routes.patients import router as patients_router
from app.api.routes.settings import router as settings_router
from app.api.routes.treatments import router as treatments_router
from app.api.routes.users import router as users_router
from app.core.config import settings
from app.core.errors import install_error_handlers
from app.api.routes.dental_chart import router as dental_chart_router
from app.api.routes.tooth_cases import router as tooth_cases_router
from app.api.routes.billing import router as billing_router
from app.api.routes.documents import router as documents_router
from app.api.routes.images import router as images_router

app = FastAPI(title="Dent-Dungeon API", version="0.1.0")

origins = [
    origin.strip()
    for origin in settings.cors_origins.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

install_error_handlers(app)

app.include_router(health_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(users_router, prefix="/api/v1")
app.include_router(settings_router, prefix="/api/v1")
app.include_router(patients_router, prefix="/api/v1")
app.include_router(catalog_router, prefix="/api/v1")
app.include_router(audit_router, prefix="/api/v1")
app.include_router(appointments_router, prefix="/api/v1")
app.include_router(treatments_router, prefix="/api/v1")
app.include_router(dashboard_router, prefix="/api/v1")
app.include_router(dental_chart_router, prefix="/api/v1")
app.include_router(tooth_cases_router, prefix="/api/v1")
app.include_router(documents_router, prefix="/api/v1")
app.include_router(images_router, prefix="/api/v1")
app.include_router(billing_router, prefix="/api/v1")

