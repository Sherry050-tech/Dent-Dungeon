
"""documents, images, billing

Revision ID: e4b7a1c08f21
Revises: a1f3c9d02b67
Create Date: 2026-12-19 00:00:00.000000
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'e4b7a1c08f21'
down_revision: Union[str, Sequence[str], None] = 'a1f3c9d02b67'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    op.create_table(
        'documents',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('clinic_id', sa.UUID(), nullable=False),
        sa.Column('patient_id', sa.UUID(), nullable=False),
        sa.Column('type', sa.Enum(
            'consent_form', 'prescription', 'lab_report',
            'referral', 'insurance', 'other',
            name='document_type'
        ), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('file_path', sa.String(length=500), nullable=False),
        sa.Column('mime_type', sa.String(length=100), nullable=False),
        sa.Column('size_bytes', sa.BigInteger(), nullable=False),
        sa.Column('index_status', sa.Enum(
            'pending', 'indexed', 'failed', name='index_status'
        ), nullable=False),
        sa.Column('uploaded_by', sa.UUID(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'patient_id'],
            ['patients.clinic_id', 'patients.id'],
            name='fk_doc_clinic_patient'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'uploaded_by'],
            ['users.clinic_id', 'users.id'],
            name='fk_doc_clinic_uploaded_by'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id'], ['clinics.id'], ondelete='CASCADE'
        ),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_index(
        'ix_doc_clinic_patient', 'documents',
        ['clinic_id', 'patient_id']
    )

    op.create_table(
        'patient_images',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('clinic_id', sa.UUID(), nullable=False),
        sa.Column('patient_id', sa.UUID(), nullable=False),
        sa.Column('tooth_case_id', sa.UUID(), nullable=True),
        sa.Column('image_type', sa.Enum(
            'xray_periapical', 'xray_bitewing', 'xray_panoramic',
            'cbct', 'intraoral_photo', 'extraoral_photo', 'other',
            name='image_type'
        ), nullable=False),
        sa.Column('file_path', sa.String(length=500), nullable=False),
        sa.Column('thumbnail_path', sa.String(length=500), nullable=True),
        sa.Column('mime_type', sa.String(length=100), nullable=False),
        sa.Column('size_bytes', sa.BigInteger(), nullable=False),
        sa.Column('taken_at', sa.Date(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('uploaded_by', sa.UUID(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'patient_id'],
            ['patients.clinic_id', 'patients.id'],
            name='fk_img_clinic_patient'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'tooth_case_id'],
            ['tooth_cases.clinic_id', 'tooth_cases.id'],
            name='fk_img_clinic_case'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'uploaded_by'],
            ['users.clinic_id', 'users.id'],
            name='fk_img_clinic_uploaded_by'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id'], ['clinics.id'], ondelete='CASCADE'
        ),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_index(
        'ix_img_clinic_patient', 'patient_images',
        ['clinic_id', 'patient_id']
    )

    op.create_table(
        'patient_image_teeth',
        sa.Column('image_id', sa.UUID(), nullable=False),
        sa.Column('tooth_number', sa.SmallInteger(), nullable=False),
        sa.Column('clinic_id', sa.UUID(), nullable=False),
        sa.Column('patient_id', sa.UUID(), nullable=False),
        sa.ForeignKeyConstraint(
            ['image_id'], ['patient_images.id'], ondelete='CASCADE'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'patient_id'],
            ['patients.clinic_id', 'patients.id'],
            name='fk_imgtooth_clinic_patient'
        ),
        sa.PrimaryKeyConstraint('image_id', 'tooth_number'),
    )

    op.create_index(
        'ix_imgtooth_clinic_patient_tooth',
        'patient_image_teeth',
        ['clinic_id', 'patient_id', 'tooth_number']
    )

    op.add_column(
        'clinics',
        sa.Column(
            'last_invoice_number',
            sa.Integer(),
            server_default='0',
            nullable=False
        )
    )

    op.create_table(
        'invoices',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('clinic_id', sa.UUID(), nullable=False),
        sa.Column('invoice_number', sa.String(length=30), nullable=False),
        sa.Column('patient_id', sa.UUID(), nullable=False),
        sa.Column('status', sa.Enum(
            'draft', 'issued', 'partially_paid', 'paid', 'void',
            name='invoice_status'
        ), nullable=False),
        sa.Column('subtotal', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('discount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('total', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('paid_amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('issued_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('due_date', sa.Date(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('void_reason', sa.Text(), nullable=True),
        sa.Column('created_by', sa.UUID(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            'total >= 0 AND subtotal >= 0 AND discount >= 0',
            name='ck_invoice_amounts_nonneg'
        ),
        sa.CheckConstraint(
            'paid_amount >= 0 AND paid_amount <= total',
            name='ck_invoice_paid_within_total'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'created_by'],
            ['users.clinic_id', 'users.id'],
            name='fk_inv_clinic_created_by'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'patient_id'],
            ['patients.clinic_id', 'patients.id'],
            name='fk_inv_clinic_patient'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id'], ['clinics.id'], ondelete='CASCADE'
        ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint(
            'clinic_id', 'id', name='uq_invoices_clinic_id_id'
        ),
        sa.UniqueConstraint(
            'clinic_id', 'invoice_number',
            name='uq_invoices_clinic_number'
        ),
    )

    op.create_index(
        'ix_inv_clinic_patient', 'invoices',
        ['clinic_id', 'patient_id']
    )
    op.create_index(
        'ix_inv_clinic_status', 'invoices',
        ['clinic_id', 'status']
    )

    # FIX: patient_treatments needs a unique constraint on this pair
    # before invoice_items can reference (clinic_id, id).
    op.create_unique_constraint(
        'uq_patient_treatments_clinic_id_id',
        'patient_treatments',
        ['clinic_id', 'id'],
    )

    op.create_table(
        'invoice_items',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('clinic_id', sa.UUID(), nullable=False),
        sa.Column('invoice_id', sa.UUID(), nullable=False),
        sa.Column('patient_treatment_id', sa.UUID(), nullable=True),
        sa.Column('description', sa.String(length=255), nullable=False),
        sa.Column('quantity', sa.Integer(), nullable=False),
        sa.Column('unit_price', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('line_total', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.CheckConstraint(
            'quantity > 0', name='ck_item_quantity_positive'
        ),
        sa.CheckConstraint(
            'unit_price >= 0 AND line_total >= 0',
            name='ck_item_amounts_nonneg'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'invoice_id'],
            ['invoices.clinic_id', 'invoices.id'],
            name='fk_item_clinic_invoice'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'patient_treatment_id'],
            ['patient_treatments.clinic_id', 'patient_treatments.id'],
            name='fk_item_clinic_treatment'
        ),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_table(
        'payments',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('clinic_id', sa.UUID(), nullable=False),
        sa.Column('invoice_id', sa.UUID(), nullable=False),
        sa.Column('amount', sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column('method', sa.Enum(
            'cash', 'card', 'bank_transfer', 'mobile_wallet', 'other',
            name='payment_method'
        ), nullable=False),
        sa.Column('reference', sa.String(length=100), nullable=True),
        sa.Column('paid_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('received_by', sa.UUID(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            'amount > 0', name='ck_payment_amount_positive'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'invoice_id'],
            ['invoices.clinic_id', 'invoices.id'],
            name='fk_pay_clinic_invoice'
        ),
        sa.ForeignKeyConstraint(
            ['clinic_id', 'received_by'],
            ['users.clinic_id', 'users.id'],
            name='fk_pay_clinic_received_by'
        ),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_index(
        'ix_pay_clinic_invoice', 'payments',
        ['clinic_id', 'invoice_id']
    )


def downgrade() -> None:
    """Downgrade schema."""

    op.drop_table('payments')
    op.drop_table('invoice_items')

    op.drop_constraint(
        'uq_patient_treatments_clinic_id_id',
        'patient_treatments',
        type_='unique',
    )

    op.drop_index('ix_inv_clinic_status', table_name='invoices')
    op.drop_index('ix_inv_clinic_patient', table_name='invoices')
    op.drop_table('invoices')

    op.drop_column('clinics', 'last_invoice_number')

    op.drop_index(
        'ix_imgtooth_clinic_patient_tooth',
        table_name='patient_image_teeth'
    )
    op.drop_table('patient_image_teeth')

    op.drop_index('ix_img_clinic_patient', table_name='patient_images')
    op.drop_table('patient_images')

    op.drop_index('ix_doc_clinic_patient', table_name='documents')
    op.drop_table('documents')
