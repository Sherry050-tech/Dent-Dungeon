"""phase2 foundation and patients and catalog

Revision ID: 536556453a72
Revises: ffd548a16dda
Create Date: 2026-12-01 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '536556453a72'
down_revision: Union[str, Sequence[str], None] = 'ffd548a16dda'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # Needed for fuzzy patient-name search (pg_trgm). Not needed on SQLite, used only by tests.
    op.execute('CREATE EXTENSION IF NOT EXISTS pg_trgm')

    op.add_column('clinics', sa.Column('last_patient_number', sa.Integer(), server_default='0', nullable=False))
    op.create_unique_constraint('uq_users_clinic_id_id', 'users', ['clinic_id', 'id'])

    op.create_table('audit_logs',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('user_id', sa.UUID(), nullable=True),
    sa.Column('action', sa.String(length=50), nullable=False),
    sa.Column('entity_type', sa.String(length=50), nullable=True),
    sa.Column('entity_id', sa.UUID(), nullable=True),
    sa.Column('details', sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), 'postgresql'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['clinic_id', 'user_id'], ['users.clinic_id', 'users.id'], name='fk_audit_logs_clinic_user'),
    sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_audit_logs_clinic_created', 'audit_logs', ['clinic_id', 'created_at'])
    op.create_index('ix_audit_logs_clinic_entity', 'audit_logs', ['clinic_id', 'entity_type', 'entity_id'])
    op.create_index('ix_audit_logs_clinic_user_created', 'audit_logs', ['clinic_id', 'user_id', 'created_at'])

    gender_enum = postgresql.ENUM('male', 'female', 'other', name='gender')
    gender_enum.create(op.get_bind(), checkfirst=True)
    gender_enum_notype = postgresql.ENUM('male', 'female', 'other', name='gender', create_type=False)

    op.create_table('patients',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('patient_number', sa.String(length=20), nullable=False),
    sa.Column('first_name', sa.String(length=80), nullable=False),
    sa.Column('last_name', sa.String(length=80), nullable=False),
    sa.Column('gender', gender_enum_notype, nullable=True),
    sa.Column('date_of_birth', sa.Date(), nullable=True),
    sa.Column('phone', sa.String(length=20), nullable=True),
    sa.Column('emergency_contact_name', sa.String(length=120), nullable=True),
    sa.Column('emergency_contact_phone', sa.String(length=20), nullable=True),
    sa.Column('allergies', sa.Text(), nullable=True),
    sa.Column('medical_history', sa.Text(), nullable=True),
    sa.Column('medications', sa.Text(), nullable=True),
    sa.Column('notes', sa.Text(), nullable=True),
    sa.Column('created_by', sa.UUID(), nullable=True),
    sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['clinic_id', 'created_by'], ['users.clinic_id', 'users.id'], name='fk_patients_clinic_created_by'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('clinic_id', 'id', name='uq_patients_clinic_id_id'),
    sa.UniqueConstraint('clinic_id', 'patient_number', name='uq_patients_clinic_number'),
    )
    op.create_index('ix_patients_clinic_name', 'patients', ['clinic_id', 'last_name', 'first_name'])
    op.create_index('ix_patients_clinic_phone', 'patients', ['clinic_id', 'phone'])
    # Fuzzy / substring name search. Must match the expression in app/services/patient_service.py exactly.
    op.execute(
        "CREATE INDEX ix_patients_name_trgm ON patients "
        "USING gin ((lower(first_name || ' ' || last_name)) gin_trgm_ops)"
    )

    op.create_table('treatment_catalog',
    sa.Column('id', sa.UUID(), nullable=False),
    sa.Column('clinic_id', sa.UUID(), nullable=False),
    sa.Column('code', sa.String(length=20), nullable=False),
    sa.Column('name', sa.String(length=150), nullable=False),
    sa.Column('category', sa.String(length=80), nullable=True),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('default_price', sa.Numeric(precision=12, scale=2), nullable=False),
    sa.Column('default_duration_min', sa.Integer(), nullable=True),
    sa.Column('is_active', sa.Boolean(), server_default=sa.true(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    sa.CheckConstraint('default_price >= 0', name='ck_catalog_price_nonneg'),
    sa.ForeignKeyConstraint(['clinic_id'], ['clinics.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('clinic_id', 'id', name='uq_catalog_clinic_id_id'),
    sa.UniqueConstraint('clinic_id', 'code', name='uq_catalog_clinic_code'),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('treatment_catalog')
    op.drop_index('ix_patients_name_trgm', table_name='patients', postgresql_using='gin')
    op.drop_index('ix_patients_clinic_phone', table_name='patients')
    op.drop_index('ix_patients_clinic_name', table_name='patients')
    op.drop_table('patients')
    postgresql.ENUM(name='gender').drop(op.get_bind(), checkfirst=True)
    op.drop_index('ix_audit_logs_clinic_user_created', table_name='audit_logs')
    op.drop_index('ix_audit_logs_clinic_entity', table_name='audit_logs')
    op.drop_index('ix_audit_logs_clinic_created', table_name='audit_logs')
    op.drop_table('audit_logs')
    op.drop_constraint('uq_users_clinic_id_id', 'users', type_='unique')
    op.drop_column('clinics', 'last_patient_number')