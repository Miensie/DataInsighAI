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


def _has_column(table: str, column: str) -> bool:
    return column in {c["name"] for c in sa.inspect(op.get_bind()).get_columns(table)}


def _has_table(table: str) -> bool:
    return sa.inspect(op.get_bind()).has_table(table)


# Tentative Novakou (abandonnée au profit de Chariow). Rendue idempotente le 14/12/2026 : la colonne plan_expires_at
# est aussi créée par d7e2f4a6b8c1 ; les deux branches sont réunies par e9f1a3c5d7b2.
def upgrade() -> None:
    if not _has_column("organizations", "plan_expires_at"):
        op.add_column("organizations", sa.Column("plan_expires_at", sa.DateTime(timezone=True), nullable=True))
    if _has_table("novakou_payments"):
        return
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
    if _has_table("novakou_payments"):
        op.drop_index("ix_novakou_payments_payment_ref", table_name="novakou_payments")
        op.drop_index("ix_novakou_payments_organization_id", table_name="novakou_payments")
        op.drop_table("novakou_payments")
    # plan_expires_at est conservée : elle appartient aussi à la branche Chariow (d7e2f4a6b8c1)
