"""Add image_url to products

Revision ID: 11c9f71948d6
Revises: 4b7080453afa
Create Date: 2026-11-30 15:28:55.014000

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = "11c9f71948d6"
down_revision: Union[str, Sequence[str], None] = "4b7080453afa"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("products", sa.Column("image_url", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("products", "image_url")
