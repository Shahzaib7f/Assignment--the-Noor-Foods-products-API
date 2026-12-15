import unittest
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock

from sqlalchemy.dialects import postgresql

from noor_foods_api import crud
from noor_foods_api.models import Product, ProductUpdate


class ProductDeletionTests(unittest.TestCase):
    def test_update_replaces_product_attributes_json_object(self) -> None:
        product = Product(
            product_id=1,
            sku="RICE-001",
            name="Basmati rice",
            category_id=1,
            supplier_id=1,
            unit_price=Decimal("2450.00"),
            attributes={"size": "5 kg", "brand": "Old"},
        )
        session = Mock()
        updated_attributes = {
            "size": "10 kg",
            "brand": "Noor",
            "aged_months": 12,
        }

        updated_product = crud.update_product(
            session,
            product,
            ProductUpdate(attributes=updated_attributes),
        )

        self.assertEqual(updated_product.attributes, updated_attributes)
        session.commit.assert_called_once_with()
        session.refresh.assert_called_once_with(product)

    def test_update_preserves_attributes_when_not_in_payload(self) -> None:
        product = Product(
            product_id=1,
            sku="RICE-001",
            name="Basmati rice",
            category_id=1,
            supplier_id=1,
            unit_price=Decimal("2450.00"),
            attributes={"size": "5 kg", "brand": "Noor"},
        )

        updated_product = crud.update_product(
            Mock(),
            product,
            ProductUpdate(name="Premium basmati rice"),
        )

        self.assertEqual(updated_product.name, "Premium basmati rice")
        self.assertEqual(
            updated_product.attributes, {"size": "5 kg", "brand": "Noor"}
        )

    def test_delete_marks_product_deleted_without_removing_row(self) -> None:
        product = SimpleNamespace(is_deleted=False)
        session = Mock()

        crud.delete_product(session, product)

        self.assertTrue(product.is_deleted)
        session.delete.assert_not_called()
        session.commit.assert_called_once_with()

    def test_product_list_excludes_deleted_products(self) -> None:
        session = Mock()
        session.exec.return_value.all.return_value = []

        crud.list_products(session)

        statement = session.exec.call_args.args[0]
        sql = str(statement.compile(dialect=postgresql.dialect()))
        self.assertIn("products.is_deleted IS false", sql)

    def test_deleted_product_is_not_found_by_id(self) -> None:
        session = Mock()
        session.get.return_value = SimpleNamespace(is_deleted=True)

        self.assertIsNone(crud.get_product(session, 1))


if __name__ == "__main__":
    unittest.main()
