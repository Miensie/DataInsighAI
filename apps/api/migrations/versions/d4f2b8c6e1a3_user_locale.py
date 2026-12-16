"""langue de chaque utilisateur (interface et e-mails)

Revision ID: d4f2b8c6e1a3
Revises: c3e8a1f5d7b9
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "d4f2b8c6e1a3"
down_revision: Union[str, Sequence[str], None] = "c3e8a1f5d7b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.add_column(sa.Column("locale", sa.String(5), nullable=False, server_default="fr"))


def downgrade() -> None:
    with op.batch_alter_table("users") as b:
        b.drop_column("locale")
