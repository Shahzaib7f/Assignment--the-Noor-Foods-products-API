"""add image urls to categories

Revision ID: cf0415dd5b3a
Revises: a3bdb017bec3
Create Date: 2026-12-01 16:12:04.694293

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "cf0415dd5b3a"
down_revision: Union[str, Sequence[str], None] = "a3bdb017bec3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "categories",
        sa.Column("image_url", sa.Text(), nullable=True),
    )
    op.execute(
        sa.text(
            """
            UPDATE categories AS c
            SET image_url = v.image_url
            FROM (VALUES
                ('Rice', '/frontend/images/rice1.jpg'),
                ('Flour', '/frontend/images/flour.jpg'),
                ('Cooking oil', '/frontend/images/oil.jpg'),
                ('Spices', '/frontend/images/indian-spices.webp'),
                ('Lentils', '/frontend/images/lentil.jpg'),
                ('Tea', '/frontend/images/tea.jfif'),
                ('Dairy', '/frontend/images/dairy.jfif'),
                ('Snacks', '/frontend/images/snacks.avif'),
                ('Beverages', '/frontend/images/beaverges.jpg'),
                ('Household', '/frontend/images/household.jpg'),
                ('Frozen food', '/frontend/images/frozeen%20food.avif')
            ) AS v(category_name, image_url)
            WHERE lower(c.name) = lower(v.category_name)
            """
        )
    )


def downgrade() -> None:
    op.drop_column("categories", "image_url")
