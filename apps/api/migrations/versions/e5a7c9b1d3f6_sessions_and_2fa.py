"""révocation des sessions, double authentification, tolérance de renouvellement

Revision ID: e5a7c9b1d3f6
Revises: d4f2b8c6e1a3
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "e5a7c9b1d3f6"
down_revision: Union[str, Sequence[str], None] = "d4f2b8c6e1a3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.add_column(sa.Column("sessions_valid_after", sa.DateTime(timezone=True), nullable=True))
        b.add_column(sa.Column("totp_secret", sa.String(64), nullable=True))
        b.add_column(sa.Column("totp_enabled_at", sa.DateTime(timezone=True), nullable=True))
        b.add_column(sa.Column("totp_last_step", sa.BigInteger(), nullable=True))
    with op.batch_alter_table("refresh_tokens") as b:
        b.add_column(sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("refresh_tokens") as b:
        b.drop_column("revoked_at")
    with op.batch_alter_table("users") as b:
        for c in ("totp_last_step", "totp_enabled_at", "totp_secret", "sessions_valid_after"):
            b.drop_column(c)
