"""statut d'abonnement Stripe sur l'organisation

Revision ID: c5a1e7d9f2b3
Revises: b3c8d2e1f004
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c5a1e7d9f2b3"
down_revision: Union[str, Sequence[str], None] = "b3c8d2e1f004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("organizations") as b:
        b.add_column(sa.Column("stripe_subscription_status", sa.String(length=30), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("organizations") as b:
        b.drop_column("stripe_subscription_status")
