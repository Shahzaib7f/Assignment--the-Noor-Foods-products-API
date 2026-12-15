import unittest
from decimal import Decimal
from unittest.mock import Mock

from pydantic import ValidationError
from sqlalchemy.dialects import postgresql

from noor_foods_api import crud
from noor_foods_api.models import (
    CheckoutCustomer,
    City,
    Customer,
    Order,
    OrderCreate,
    OrderItem,
    OrderItemCreate,
    Product,
    utc_now,
)


class OrderCreationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.product = Product(
            product_id=12,
            sku="RICE-012",
            name="Basmati rice",
            category_id=1,
            supplier_id=1,
            unit_price=Decimal("10.50"),
            stock_quantity=3,
            is_discontinued=False,
            is_deleted=False,
        )
        self.session = Mock()
        self.session.get.return_value = City(
            city_id=3,
            name="Lahore",
            province="Punjab",
        )
        customer_result = Mock()
        customer_result.first.return_value = None
        product_result = Mock()
        product_result.all.return_value = [self.product]
        self.session.exec.side_effect = [customer_result, product_result]

        def assign_ids(entity: object) -> None:
            if isinstance(entity, Customer) and entity.customer_id is None:
                entity.customer_id = 53
            elif isinstance(entity, Order):
                entity.order_id = 6001

        self.session.add.side_effect = assign_ids

    def payload(self, quantity: int = 1) -> OrderCreate:
        return OrderCreate(
            customer=CheckoutCustomer(
                full_name="Sample Customer",
                email="SHOPPER@EXAMPLE.COM",
                phone="  +92 300 1234567  ",
                city_id=3,
            ),
            items=[
                OrderItemCreate(product_id=12, quantity=quantity),
                OrderItemCreate(product_id=12, quantity=2),
            ],
        )

    def test_create_order_merges_lines_and_decrements_stock(self) -> None:
        order = crud.create_order(self.session, self.payload())

        self.assertEqual(order.order_id, 6001)
        self.assertEqual(order.customer_id, 53)
        self.assertEqual(order.total, Decimal("31.50"))
        self.assertEqual(len(order.items), 1)
        self.assertEqual(order.items[0].quantity, 3)
        self.assertEqual(self.product.stock_quantity, 0)
        created_items = [
            call.args[0]
            for call in self.session.add.call_args_list
            if isinstance(call.args[0], OrderItem)
        ]
        self.assertEqual(len(created_items), 1)
        self.assertEqual(created_items[0].quantity, 3)
        self.assertEqual(created_items[0].unit_price, Decimal("10.50"))
        product_statement = self.session.exec.call_args_list[1].args[0]
        self.assertIn(
            "FOR UPDATE",
            str(product_statement.compile(dialect=postgresql.dialect())),
        )
        self.session.commit.assert_called_once_with()
        self.session.refresh.assert_called_once()

    def test_insufficient_stock_does_not_create_order_or_decrement_stock(
        self,
    ) -> None:
        self.product.stock_quantity = 2

        with self.assertRaises(crud.InsufficientStockError):
            crud.create_order(self.session, self.payload())

        self.assertEqual(self.product.stock_quantity, 2)
        self.session.add.assert_not_called()
        self.session.commit.assert_not_called()

    def test_create_order_reuses_customer_with_matching_email(self) -> None:
        existing_customer = Customer(
            customer_id=91,
            full_name="Previous Name",
            email="shopper@example.com",
            city_id=3,
            signed_up_at=utc_now(),
        )
        customer_result = Mock()
        customer_result.first.return_value = existing_customer
        product_result = Mock()
        product_result.all.return_value = [self.product]
        self.session.exec.side_effect = [customer_result, product_result]

        order = crud.create_order(self.session, self.payload(quantity=1))

        customers_added = [
            call.args[0]
            for call in self.session.add.call_args_list
            if isinstance(call.args[0], Customer)
        ]
        self.assertEqual(order.customer_id, 91)
        self.assertEqual(customers_added, [existing_customer])
        self.assertEqual(existing_customer.full_name, "Sample Customer")
        self.assertEqual(existing_customer.phone, "+92 300 1234567")

    def test_checkout_normalizes_email_and_phone(self) -> None:
        customer = CheckoutCustomer(
            full_name="Sample Customer",
            email=" SHOPPER@EXAMPLE.COM ",
            phone="  +92 300 1234567  ",
            city_id=3,
        )

        self.assertEqual(customer.email, "shopper@example.com")
        self.assertEqual(customer.phone, "+92 300 1234567")

    def test_checkout_rejects_invalid_email(self) -> None:
        with self.assertRaises(ValidationError):
            CheckoutCustomer(
                full_name="Sample Customer",
                email="not-an-email",
                city_id=3,
            )


if __name__ == "__main__":
    unittest.main()
