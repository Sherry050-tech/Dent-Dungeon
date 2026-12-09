# Importing every model module here registers all tables with SQLAlchemy and Alembic.
from app.models import core, audit, patient, catalog, appointment, treatment  # noqa: F401