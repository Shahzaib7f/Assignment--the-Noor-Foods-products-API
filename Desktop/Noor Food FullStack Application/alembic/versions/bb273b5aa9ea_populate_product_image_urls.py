"""populate product image urls

Revision ID: bb273b5aa9ea
Revises: 11c9f71948d6
Create Date: 2026-12-01 15:19:51.753770

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'bb273b5aa9ea'
down_revision: Union[str, Sequence[str], None] = '11c9f71948d6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE products AS p
            SET image_url = v.image_url
            FROM (VALUES
                ('Rice', '/frontend/images/rice1.jpg'),
                ('Flour', '/frontend/images/flour.jpg'),
                ('Cooking oil', '/frontend/images/oil.jpg'),
                ('Spices', '/frontend/images/indian-spices.webp'),
                ('Lentils', '/frontend/images/lentil.jpg'),
                ('Tea', '/frontend/images/tea.jfif'),
                ('Dairy', '/frontend/images/dairy.jfif'),
                ('Snacks', '/frontend/images/snacks.avif')
            ) AS v(category_name, image_url)
            JOIN categories AS c
              ON lower(c.name) = lower(v.category_name)
            WHERE p.category_id = c.category_id
            """
        )
    )

    op.execute(
        sa.text(
            """
            UPDATE products
            SET image_url = '/frontend/images/honey.jpg'
            WHERE lower(name) LIKE '%honey%'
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
                '/frontend/images/rice1.jpg',
                '/frontend/images/flour.jpg',
                '/frontend/images/oil.jpg',
                '/frontend/images/indian-spices.webp',
                '/frontend/images/lentil.jpg',
                '/frontend/images/tea.jfif',
                '/frontend/images/dairy.jfif',
                '/frontend/images/snacks.avif',
                '/frontend/images/honey.jpg'
            )
            """
        )
    )
