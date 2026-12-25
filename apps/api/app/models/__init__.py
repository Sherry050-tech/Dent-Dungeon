# Importing every model module here registers all tables with SQLAlchemy and Alembic.
from app.models import (core, audit, patient, catalog, appointment, treatment, dental_chart, tooth_case,
                        document, patient_image, billing)  # noqa: F401