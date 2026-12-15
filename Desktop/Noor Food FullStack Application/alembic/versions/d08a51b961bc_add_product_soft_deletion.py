"""add product soft deletion

Revision ID: d08a51b961bc
Revises: cf0415dd5b3a
Create Date: 2026-12-03 10:40:00.000000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "d08a51b961bc"
down_revision: Union[str, Sequence[str], None] = "cf0415dd5b3a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column(
            "is_deleted",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.alter_column("products", "is_deleted", server_default=None)


def downgrade() -> None:
    op.drop_column("products", "is_deleted")
