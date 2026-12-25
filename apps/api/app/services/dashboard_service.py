
"""Today's numbers for the dashboard, in the clinic's own time zone."""

from datetime import datetime, time, timedelta, timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.appointment import Appointment, AppointmentStatus
from app.models.billing import Invoice, InvoiceStatus, Payment
from app.models.core import ClinicSettings, User, UserRole
from app.models.patient import Patient


_ACTIVE_TODAY = (
    AppointmentStatus.scheduled,
    AppointmentStatus.confirmed,
    AppointmentStatus.in_progress,
)


def summary(db: Session, user: User) -> dict:
    settings_row = db.scalar(
        select(ClinicSettings).where(
            ClinicSettings.clinic_id == user.clinic_id
        )
    )

    tz = ZoneInfo(settings_row.timezone if settings_row else "Asia/Karachi")
    now_local = datetime.now(tz)

    day_start = datetime.combine(
        now_local.date(),
        time.min,
        tzinfo=tz,
    ).astimezone(timezone.utc)

    day_end = day_start + timedelta(days=1)

    cond = [
        Appointment.clinic_id == user.clinic_id,
        Appointment.start_time >= day_start,
        Appointment.start_time < day_end,
    ]

    if user.role == UserRole.doctor:
        cond.append(Appointment.doctor_id == user.id)

    total = db.scalar(
        select(func.count())
        .select_from(Appointment)
        .where(*cond)
    ) or 0

    completed = db.scalar(
        select(func.count())
        .select_from(Appointment)
        .where(
            *cond,
            Appointment.status == AppointmentStatus.completed,
        )
    ) or 0

    remaining = db.scalar(
        select(func.count())
        .select_from(Appointment)
        .where(
            *cond,
            Appointment.status.in_(_ACTIVE_TODAY),
        )
    ) or 0

    new_patients = db.scalar(
        select(func.count())
        .select_from(Patient)
        .where(
            Patient.clinic_id == user.clinic_id,
            Patient.created_at >= day_start,
            Patient.created_at < day_end,
        )
    ) or 0

    upcoming_cond = [
        Appointment.clinic_id == user.clinic_id,
        Appointment.start_time >= datetime.now(timezone.utc),
        Appointment.status.in_(_ACTIVE_TODAY),
    ]

    if user.role == UserRole.doctor:
        upcoming_cond.append(Appointment.doctor_id == user.id)

    upcoming = db.scalars(
        select(Appointment)
        .where(*upcoming_cond)
        .order_by(Appointment.start_time)
        .limit(5)
    ).all()

    recent = db.scalars(
        select(Patient)
        .where(
            Patient.clinic_id == user.clinic_id,
            Patient.deleted_at.is_(None),
        )
        .order_by(Patient.created_at.desc())
        .limit(5)
    ).all()

    revenue = None
    outstanding_balance = None

    if user.role != UserRole.doctor:
        revenue = db.scalar(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.clinic_id == user.clinic_id,
                Payment.paid_at >= day_start,
                Payment.paid_at < day_end,
            )
        ) or Decimal("0.00")

        outstanding_balance = db.scalar(
            select(
                func.coalesce(
                    func.sum(Invoice.total - Invoice.paid_amount),
                    0,
                )
            ).where(
                Invoice.clinic_id == user.clinic_id,
                Invoice.status.in_(
                    (InvoiceStatus.issued, InvoiceStatus.partially_paid)
                ),
            )
        ) or Decimal("0.00")

    return {
        "today": {
            "date": now_local.date().isoformat(),
            "appointments_total": total,
            "appointments_completed": completed,
            "appointments_remaining": remaining,
            "new_patients": new_patients,
        },
        "upcoming_appointments": list(upcoming),
        "recent_patients": list(recent),
        "revenue": revenue,
        "outstanding_balance": outstanding_balance,
    }
