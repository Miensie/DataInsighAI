"""fusion des deux têtes de migration : Chariow (d7e2f4a6b8c1) et l'ancienne tentative Novakou (b7c4f2a109d3)

Revision ID: e9f1a3c5d7b2
Revises: d7e2f4a6b8c1, b7c4f2a109d3
"""
from typing import Sequence, Union

revision: str = "e9f1a3c5d7b2"
down_revision: Union[str, Sequence[str], None] = ("d7e2f4a6b8c1", "b7c4f2a109d3")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
