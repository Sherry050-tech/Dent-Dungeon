"""appointments and patient treatments

Revision ID: 7dd8c901ae85
Revises: 536556453a72
Create Date: 2026-12-06 12:14:32.383525

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '7dd8c901ae85'
down_revision: Union[str, Sequence[str], None] = '536556453a72'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Needed for the EXCLUDE constraint below (no double booking).
    op.execute('CREATE EXTENSION IF NOT EXISTS btree_gist')

    op.create_table('appointments',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('patient_id', sa.UUID(), nullable=False),
    sa.Column('doctor_id', sa.UUID(), nullable=False),
    sa.Column('start_time', sa.DateTime(timezone=True), nullable=False),
    sa.Column('end_time', sa.DateTime(timezone=True), nullable=False),
    sa.Column('status', sa.Enum('scheduled', 'confirmed', 'in_progress', 'completed', 'cancelled', 'no_show', name='appointment_status'), nullable=False),
    sa.Column('reason', sa.String(length=255), nullable=True),
    sa.Column('notes', sa.Text(), nullable=True),
    sa.Column('cancelled_reason', sa.String(length=255), nullable=True),
    sa.Column('created_by', sa.UUID(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint('end_time > start_time', name='ck_appointments_end_after_start'),
    sa.ForeignKeyConstraint(['clinic_id', 'created_by'], ['users.clinic_id', 'users.id'], name='fk_appt_clinic_created_by'),
    sa.ForeignKeyConstraint(['clinic_id', 'doctor_id'], ['users.clinic_id', 'users.id'], name='fk_appt_clinic_doctor'),
    sa.ForeignKeyConstraint(['clinic_id', 'patient_id'], ['patients.clinic_id', 'patients.id'], name='fk_appt_clinic_patient'),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('clinic_id', 'id', name='uq_appointments_clinic_id_id'),
    )
    op.create_index('ix_appt_clinic_doctor_start', 'appointments', ['clinic_id', 'doctor_id', 'start_time'])
    op.create_index('ix_appt_clinic_patient_start', 'appointments', ['clinic_id', 'patient_id', 'start_time'])
    op.create_index('ix_appt_clinic_start', 'appointments', ['clinic_id', 'start_time'])

    # No double booking: one doctor cannot have two overlapping ACTIVE appointments.
    # Cancelled and no-show appointments are excluded so a freed slot can be reused.
    op.execute("""
        ALTER TABLE appointments ADD CONSTRAINT no_double_booking
        EXCLUDE USING gist (
            doctor_id WITH =,
            tstzrange(start_time, end_time) WITH &&
        ) WHERE (status NOT IN ('cancelled', 'no_show'))
    """)

    op.create_table('patient_treatments',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('patient_id', sa.UUID(), nullable=False),
    sa.Column('catalog_id', sa.UUID(), nullable=False),
    sa.Column('appointment_id', sa.UUID(), nullable=True),
    sa.Column('doctor_id', sa.UUID(), nullable=False),
    sa.Column('tooth_number', sa.SmallInteger(), nullable=True),
    sa.Column('surfaces', sa.String(length=6), nullable=True),
    sa.Column('status', sa.Enum('planned', 'in_progress', 'completed', 'cancelled', name='treatment_status'), nullable=False),
    sa.Column('price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('discount', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('notes', sa.Text(), nullable=True),
    sa.Column('performed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint('discount >= 0 AND discount <= price', name='ck_treatment_discount_range'),
    sa.CheckConstraint('surfaces IS NULL OR tooth_number IS NOT NULL', name='ck_treatment_surfaces_need_tooth'),
    sa.CheckConstraint(
        "tooth_number IS NULL OR "
        "((tooth_number / 10 BETWEEN 1 AND 4 AND tooth_number % 10 BETWEEN 1 AND 8) OR "
        " (tooth_number / 10 BETWEEN 5 AND 8 AND tooth_number % 10 BETWEEN 1 AND 5))",
        name='ck_treatment_valid_fdi_tooth',
    ),
    sa.ForeignKeyConstraint(['clinic_id', 'appointment_id'], ['appointments.clinic_id', 'appointments.id'], name='fk_pt_clinic_appointment'),
    sa.ForeignKeyConstraint(['clinic_id', 'catalog_id'], ['treatment_catalog.clinic_id', 'treatment_catalog.id'], name='fk_pt_clinic_catalog'),
    sa.ForeignKeyConstraint(['clinic_id', 'doctor_id'], ['users.clinic_id', 'users.id'], name='fk_pt_clinic_doctor'),
    sa.ForeignKeyConstraint(['clinic_id', 'patient_id'], ['patients.clinic_id', 'patients.id'], name='fk_pt_clinic_patient'),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_pt_clinic_patient_status', 'patient_treatments', ['clinic_id', 'patient_id', 'status'])
    op.create_index('ix_pt_clinic_patient_tooth', 'patient_treatments', ['clinic_id', 'patient_id', 'tooth_number'])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index('ix_pt_clinic_patient_tooth', table_name='patient_treatments')
    op.drop_index('ix_pt_clinic_patient_status', table_name='patient_treatments')
    op.drop_table('patient_treatments')
    op.execute('ALTER TABLE appointments DROP CONSTRAINT no_double_booking')
    op.drop_index('ix_appt_clinic_start', table_name='appointments')
    op.drop_index('ix_appt_clinic_patient_start', table_name='appointments')
    op.drop_index('ix_appt_clinic_doctor_start', table_name='appointments')
    op.drop_table('appointments')