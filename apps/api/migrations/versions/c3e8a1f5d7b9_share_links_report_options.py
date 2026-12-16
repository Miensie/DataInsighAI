"""liens de partage en lecture seule et options des rapports (pour les refaire sur le fichier suivant)

Revision ID: c3e8a1f5d7b9
Revises: b9d3f1a7c2e4
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "c3e8a1f5d7b9"
down_revision: Union[str, Sequence[str], None] = "b9d3f1a7c2e4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "share_links",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("organization_id", sa.String(36), nullable=False),
        sa.Column("target_type", sa.String(20), nullable=False),
        sa.Column("target_id", sa.String(36), nullable=False),
        sa.Column("token", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("views", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("last_viewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.String(36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_share_links_organization_id", "share_links", ["organization_id"])
    op.create_index("ix_share_links_target_id", "share_links", ["target_id"])
    op.create_index("ix_share_links_token", "share_links", ["token"], unique=True)
    with op.batch_alter_table("reports") as b:
        b.add_column(sa.Column("options", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("reports") as b:
        b.drop_column("options")
    op.drop_index("ix_share_links_token", table_name="share_links")
    op.drop_index("ix_share_links_target_id", table_name="share_links")
    op.drop_index("ix_share_links_organization_id", table_name="share_links")
    op.drop_table("share_links")
