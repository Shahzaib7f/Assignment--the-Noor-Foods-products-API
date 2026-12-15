from decimal import Decimal

from sqlalchemy import func
from sqlmodel import Session, col, select

from .models import (
    Category,
    City,
    CityRead,
    Customer,
    Order,
    OrderCreate,
    OrderDetailRead,
    OrderItem,
    OrderItemRead,
    OrderPage,
    OrderSummary,
    Product,
    ProductCreate,
    ProductUpdate,
    utc_now,
)


class CheckoutError(Exception):
    pass


class CheckoutValidationError(CheckoutError):
    pass


class InsufficientStockError(CheckoutError):
    pass


def list_checkout_cities(session: Session) -> list[CityRead]:
    cities = session.exec(select(City).order_by(col(City.name))).all()
    return [
        CityRead(city_id=city.city_id, name=city.name, province=city.province)
        for city in cities
        if city.city_id is not None
    ]


def list_categories(session: Session) -> list[Category]:
    statement = select(Category).order_by(col(Category.category_id))
    return list(session.exec(statement).all())


def list_products(
    session: Session,
    *,
    category_id: int | None = None,
    search: str | None = None,
    in_stock: bool | None = None,
    limit: int = 20,
    offset: int = 0,
) -> list[Product]:
    statement = select(Product).where(Product.is_deleted.is_(False))

    if category_id is not None:
        statement = statement.where(Product.category_id == category_id)
    if search is not None:
        statement = statement.where(col(Product.name).ilike(f"%{search}%"))
    if in_stock is True:
        statement = statement.where(Product.stock_quantity > 0)
    if in_stock is False:
        statement = statement.where(Product.stock_quantity == 0)

    statement = (
        statement.order_by(col(Product.product_id)).offset(offset).limit(limit)
    )
    return list(session.exec(statement).all())


def get_product(session: Session, product_id: int) -> Product | None:
    product = session.get(Product, product_id)
    return product if product is not None and not product.is_deleted else None


def create_product(session: Session, payload: ProductCreate) -> Product:
    product = Product.model_validate(payload)
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def update_product(
    session: Session, product: Product, payload: ProductUpdate
) -> Product:
    updates = payload.model_dump(exclude_unset=True)
    if "attributes" in updates:
        product.attributes = updates.pop("attributes")
    product.sqlmodel_update(updates)
    session.add(product)
    session.commit()
    session.refresh(product)
    return product


def delete_product(session: Session, product: Product) -> None:
    product.is_deleted = True
    session.commit()


def get_category(session: Session, category_id: int) -> Category | None:
    return session.get(Category, category_id)


def _order_summary(
    order: Order, subtotal: Decimal, item_count: int
) -> OrderSummary:
    return OrderSummary(
        order_id=order.order_id,
        customer_id=order.customer_id,
        ordered_at=order.ordered_at,
        status=order.status,
        rider_id=order.rider_id,
        delivery_fee=order.delivery_fee,
        delivered_at=order.delivered_at,
        item_count=item_count,
        total=subtotal + order.delivery_fee,
    )


def list_orders(
    session: Session,
    *,
    limit: int,
    offset: int,
    status: str | None = None,
) -> OrderPage:
    statement = select(Order)
    count_statement = select(func.count()).select_from(Order)
    if status is not None:
        statement = statement.where(Order.status == status)
        count_statement = count_statement.where(Order.status == status)

    total_orders = session.exec(count_statement).one()
    orders = list(
        session.exec(
            statement.order_by(
                col(Order.ordered_at).desc(),
                col(Order.order_id).desc(),
            )
            .offset(offset)
            .limit(limit)
        ).all()
    )

    item_totals: dict[int, tuple[Decimal, int]] = {}
    order_ids = [
        order.order_id for order in orders if order.order_id is not None
    ]
    if order_ids:
        rows = session.exec(
            select(
                OrderItem.order_id,
                func.sum(OrderItem.quantity * OrderItem.unit_price),
                func.count(OrderItem.product_id),
            )
            .where(col(OrderItem.order_id).in_(order_ids))
            .group_by(OrderItem.order_id)
        ).all()
        item_totals = {
            order_id: (subtotal or Decimal("0"), item_count)
            for order_id, subtotal, item_count in rows
            if order_id is not None
        }

    summaries = [
        _order_summary(
            order,
            *item_totals.get(order.order_id, (Decimal("0"), 0)),
        )
        for order in orders
    ]
    return OrderPage(
        orders=summaries,
        total_orders=total_orders,
        limit=limit,
        offset=offset,
    )


def get_order_detail(session: Session, order_id: int) -> OrderDetailRead | None:
    order = session.get(Order, order_id)
    if order is None or order.order_id is None:
        return None

    rows = session.exec(
        select(
            OrderItem.product_id,
            Product.sku,
            Product.name,
            OrderItem.quantity,
            OrderItem.unit_price,
        )
        .join(Product, Product.product_id == OrderItem.product_id)
        .where(OrderItem.order_id == order_id)
        .order_by(Product.product_id)
    ).all()

    items: list[OrderItemRead] = []
    subtotal = Decimal("0")
    for product_id, sku, name, quantity, unit_price in rows:
        line_total = unit_price * quantity
        subtotal += line_total
        items.append(
            OrderItemRead(
                product_id=product_id,
                sku=sku,
                product_name=name,
                quantity=quantity,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    summary = _order_summary(order, subtotal, len(items))
    return OrderDetailRead(**summary.model_dump(), items=items)


def create_order(session: Session, payload: OrderCreate) -> OrderDetailRead:
    city = session.get(City, payload.customer.city_id)
    if city is None:
        raise CheckoutValidationError("Select a valid delivery city.")

    customer = session.exec(
        select(Customer)
        .where(func.lower(Customer.email) == payload.customer.email)
        .with_for_update()
    ).first()
    if customer is not None and not customer.is_active:
        raise CheckoutValidationError("This customer account is not active.")

    quantities: dict[int, int] = {}
    for item in payload.items:
        quantities[item.product_id] = (
            quantities.get(item.product_id, 0) + item.quantity
        )

    products = session.exec(
        select(Product)
        .where(
            col(Product.product_id).in_(quantities),
            Product.is_deleted.is_(False),
        )
        .order_by(col(Product.product_id))
        .with_for_update()
    ).all()
    products_by_id = {
        product.product_id: product
        for product in products
        if product.product_id is not None
    }
    if len(products_by_id) != len(quantities):
        raise CheckoutValidationError(
            "One or more products are no longer available."
        )

    for product_id, quantity in quantities.items():
        product = products_by_id[product_id]
        if product.is_discontinued:
            raise CheckoutValidationError(
                f"{product.name} is no longer available."
            )
        if product.stock_quantity < quantity:
            raise InsufficientStockError(
                f"Only {product.stock_quantity} of {product.name} "
                "are currently in stock."
            )

    if customer is None:
        customer = Customer(
            full_name=payload.customer.full_name,
            email=payload.customer.email,
            phone=payload.customer.phone,
            city_id=payload.customer.city_id,
            signed_up_at=utc_now(),
        )
    else:
        customer.full_name = payload.customer.full_name
        if payload.customer.phone is not None:
            customer.phone = payload.customer.phone
        customer.city_id = payload.customer.city_id
    session.add(customer)
    session.flush()
    if customer.customer_id is None:
        raise RuntimeError("The database did not assign a customer ID.")

    order = Order(
        customer_id=customer.customer_id,
        status="pending",
        delivery_fee=Decimal("0.00"),
        ordered_at=utc_now(),
    )
    session.add(order)
    session.flush()
    if order.order_id is None:
        raise RuntimeError("The database did not assign an order ID.")

    subtotal = Decimal("0.00")
    order_items: list[OrderItemRead] = []
    for product_id, quantity in quantities.items():
        product = products_by_id[product_id]
        product.stock_quantity -= quantity
        session.add(
            OrderItem(
                order_id=order.order_id,
                product_id=product_id,
                quantity=quantity,
                unit_price=product.unit_price,
            )
        )
        line_total = product.unit_price * quantity
        subtotal += line_total
        order_items.append(
            OrderItemRead(
                product_id=product_id,
                sku=product.sku,
                product_name=product.name,
                quantity=quantity,
                unit_price=product.unit_price,
                line_total=line_total,
            )
        )

    session.commit()
    session.refresh(order)
    summary = _order_summary(order, subtotal, len(order_items))
    return OrderDetailRead(**summary.model_dump(), items=order_items)
