"""Modèles enregistrés (prédictions) et invitations d'équipe

Revision ID: f2b6c8d0e4a1
Revises: e9f1a3c5d7b2
Create Date: 2026-12-14
"""
import sqlalchemy as sa
from alembic import op

revision = "f2b6c8d0e4a1"
down_revision = "e9f1a3c5d7b2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    tables = set(sa.inspect(op.get_bind()).get_table_names())
    if "trained_models" not in tables:
        op.create_table(
            "trained_models",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("organization_id", sa.String(36), nullable=False),
            sa.Column("project_id", sa.String(36), sa.ForeignKey("projects.id", ondelete="CASCADE"), nullable=False),
            sa.Column("dataset_id", sa.String(36), nullable=False),
            sa.Column("analysis_id", sa.String(36), nullable=True),
            sa.Column("name", sa.String(200), nullable=False),
            sa.Column("task", sa.String(20), nullable=False),
            sa.Column("algorithm", sa.String(30), nullable=False),
            sa.Column("target", sa.String(200), nullable=False),
            sa.Column("features", sa.JSON(), nullable=False),
            sa.Column("feature_schema", sa.JSON(), nullable=False),
            sa.Column("metrics", sa.JSON(), nullable=False),
            sa.Column("storage_key", sa.String(255), nullable=False),
            sa.Column("signature", sa.String(64), nullable=False),
            sa.Column("engine_version", sa.String(20), nullable=False),
            sa.Column("created_by", sa.String(36), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        for col in ("organization_id", "project_id", "dataset_id", "created_at"):
            op.create_index(f"ix_trained_models_{col}", "trained_models", [col])
    if "invitations" not in tables:
        op.create_table(
            "invitations",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("organization_id", sa.String(36), sa.ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False),
            sa.Column("email", sa.String(320), nullable=False),
            sa.Column("role", sa.String(20), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("created_by", sa.String(36), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_invitations_organization_id", "invitations", ["organization_id"])
        op.create_index("ix_invitations_email", "invitations", ["email"])


def downgrade() -> None:
    op.drop_table("invitations")
    op.drop_table("trained_models")
