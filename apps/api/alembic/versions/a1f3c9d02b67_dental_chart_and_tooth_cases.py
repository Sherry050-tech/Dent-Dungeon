"""dental chart and tooth cases

Revision ID: a1f3c9d02b67
Revises: 7dd8c901ae85
Create Date: 2026-12-18 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'a1f3c9d02b67'
down_revision: Union[str, Sequence[str], None] = '7dd8c901ae85'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # tooth_cases must come before dental_chart_entries and before the tooth_case_id column
    # on patient_treatments, since both reference it.
    op.create_table('tooth_cases',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('patient_id', sa.UUID(), nullable=False),
    sa.Column('tooth_number', sa.SmallInteger(), nullable=False),
    sa.Column('title', sa.String(length=180), nullable=False),
    sa.Column('status', sa.Enum('open', 'in_progress', 'resolved', 'closed', name='tooth_case_status'), nullable=False),
    sa.Column('diagnosis_notes', sa.Text(), nullable=True),
    sa.Column('treatment_plan', sa.Text(), nullable=True),
    sa.Column('created_by', sa.UUID(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('closed_at', sa.DateTime(timezone=True), nullable=True),
    sa.CheckConstraint(
        "(tooth_number / 10 BETWEEN 1 AND 4 AND tooth_number % 10 BETWEEN 1 AND 8) OR "
        "(tooth_number / 10 BETWEEN 5 AND 8 AND tooth_number % 10 BETWEEN 1 AND 5)",
        name='ck_tooth_case_valid_fdi_tooth',
    ),
    sa.ForeignKeyConstraint(['clinic_id', 'created_by'], ['users.clinic_id', 'users.id'], name='fk_case_clinic_created_by'),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('clinic_id', 'id', name='uq_tooth_cases_clinic_id_id'),
    )
    op.create_index('ix_case_clinic_patient_tooth', 'tooth_cases', ['clinic_id', 'patient_id', 'tooth_number'])
    op.create_index('ix_case_clinic_patient_status', 'tooth_cases', ['clinic_id', 'patient_id', 'status'])
    # patients foreign key added separately: patients already has a composite unique on (clinic_id, id)
    op.execute(
        "ALTER TABLE tooth_cases ADD CONSTRAINT fk_case_clinic_patient "
        "FOREIGN KEY (clinic_id, patient_id) REFERENCES patients (clinic_id, id)"
    )

    op.create_table('dental_chart_entries',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('patient_id', sa.UUID(), nullable=False),
    sa.Column('tooth_case_id', sa.UUID(), nullable=True),
    sa.Column('tooth_number', sa.SmallInteger(), nullable=False),
    sa.Column('surface', sa.String(length=1), nullable=True),
    sa.Column('condition', sa.Enum('healthy', 'cavity', 'filled', 'crown', 'root_canal', 'extracted', 'missing',
                                   'implant', 'bridge', 'fractured', 'impacted', 'other', name='tooth_condition'), nullable=False),
    sa.Column('notes', sa.Text(), nullable=True),
    sa.Column('recorded_by', sa.UUID(), nullable=False),
    sa.Column('recorded_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint(
        "(tooth_number / 10 BETWEEN 1 AND 4 AND tooth_number % 10 BETWEEN 1 AND 8) OR "
        "(tooth_number / 10 BETWEEN 5 AND 8 AND tooth_number % 10 BETWEEN 1 AND 5)",
        name='ck_chart_valid_fdi_tooth',
    ),
    sa.ForeignKeyConstraint(['clinic_id', 'patient_id'], ['patients.clinic_id', 'patients.id'], name='fk_chart_clinic_patient'),
    sa.ForeignKeyConstraint(['clinic_id', 'tooth_case_id'], ['tooth_cases.clinic_id', 'tooth_cases.id'], name='fk_chart_clinic_case'),
    sa.ForeignKeyConstraint(['clinic_id', 'recorded_by'], ['users.clinic_id', 'users.id'], name='fk_chart_clinic_recorded_by'),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_chart_clinic_patient_tooth', 'dental_chart_entries', ['clinic_id', 'patient_id', 'tooth_number', 'recorded_at'])

    # tooth_case_id link on patient_treatments (fixes the gap: treatments can now belong to a case)
    op.add_column('patient_treatments', sa.Column('tooth_case_id', sa.UUID(), nullable=True))
    op.create_foreign_key('fk_pt_clinic_case', 'patient_treatments', 'tooth_cases',
                          ['clinic_id', 'tooth_case_id'], ['clinic_id', 'id'])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('fk_pt_clinic_case', 'patient_treatments', type_='foreignkey')
    op.drop_column('patient_treatments', 'tooth_case_id')
    op.drop_index('ix_chart_clinic_patient_tooth', table_name='dental_chart_entries')
    op.drop_table('dental_chart_entries')
    op.drop_index('ix_case_clinic_patient_status', table_name='tooth_cases')
    op.drop_index('ix_case_clinic_patient_tooth', table_name='tooth_cases')
    op.drop_table('tooth_cases')