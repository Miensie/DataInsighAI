"""rappels de fin de pass : échéance concernée et dernier rappel envoyé

Revision ID: a4d9e2c7f1b5
Revises: f2b6c8d0e4a1
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "a4d9e2c7f1b5"
down_revision: Union[str, Sequence[str], None] = "f2b6c8d0e4a1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("organizations") as b:
        b.add_column(sa.Column("reminder_for", sa.DateTime(timezone=True), nullable=True))
        b.add_column(sa.Column("reminder_stage", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    with op.batch_alter_table("organizations") as b:
        b.drop_column("reminder_stage")
        b.drop_column("reminder_for")
