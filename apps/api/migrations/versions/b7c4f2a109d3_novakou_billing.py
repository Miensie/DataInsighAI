"""Add Novakou subscription payments.

Revision ID: b7c4f2a109d3
Revises: 1a590b681422
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b7c4f2a109d3"
down_revision: Union[str, Sequence[str], None] = "1a590b681422"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("organizations", sa.Column("plan_expires_at", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "novakou_payments",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("payment_ref", sa.String(length=200), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("plan", sa.String(length=20), nullable=False),
        sa.Column("link_id", sa.String(length=100), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_novakou_payments_organization_id", "novakou_payments", ["organization_id"])
    op.create_index("ix_novakou_payments_payment_ref", "novakou_payments", ["payment_ref"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_novakou_payments_payment_ref", table_name="novakou_payments")
    op.drop_index("ix_novakou_payments_organization_id", table_name="novakou_payments")
    op.drop_table("novakou_payments")
    op.drop_column("organizations", "plan_expires_at")
