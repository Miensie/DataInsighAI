"""stripe billing : identifiants Stripe sur l'organisation + table d'idempotence des webhooks

Revision ID: 7c1d2e9a4b10
Revises: 1a590b681422
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "7c1d2e9a4b10"
down_revision: Union[str, Sequence[str], None] = "1a590b681422"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("organizations") as b:
        b.add_column(sa.Column("stripe_customer_id", sa.String(length=64), nullable=True))
        b.add_column(sa.Column("stripe_subscription_id", sa.String(length=64), nullable=True))
        b.create_index("ix_organizations_stripe_customer_id", ["stripe_customer_id"])
        b.create_index("ix_organizations_stripe_subscription_id", ["stripe_subscription_id"])
    op.create_table(
        "stripe_events",
        sa.Column("id", sa.String(length=80), nullable=False),
        sa.Column("type", sa.String(length=80), nullable=False),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("stripe_events")
    with op.batch_alter_table("organizations") as b:
        b.drop_index("ix_organizations_stripe_subscription_id")
        b.drop_index("ix_organizations_stripe_customer_id")
        b.drop_column("stripe_subscription_id")
        b.drop_column("stripe_customer_id")
