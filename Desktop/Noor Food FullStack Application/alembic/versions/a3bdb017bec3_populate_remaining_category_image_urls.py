"""populate remaining category image urls

Revision ID: a3bdb017bec3
Revises: bb273b5aa9ea
Create Date: 2026-12-01 15:39:18.697744

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a3bdb017bec3"
down_revision: Union[str, Sequence[str], None] = "bb273b5aa9ea"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE products AS p
            SET image_url = v.image_url
            FROM (VALUES
                ('Beverages', '/frontend/images/beaverges.jpg'),
                ('Household', '/frontend/images/household.jpg'),
                ('Frozen food', '/frontend/images/frozeen%20food.avif')
            ) AS v(category_name, image_url)
            JOIN categories AS c
              ON lower(c.name) = lower(v.category_name)
            WHERE p.category_id = c.category_id
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE products
            SET image_url = NULL
            WHERE image_url IN (
                '/frontend/images/beaverges.jpg',
                '/frontend/images/household.jpg',
                '/frontend/images/frozeen%20food.avif'
            )
            """
        )
    )
