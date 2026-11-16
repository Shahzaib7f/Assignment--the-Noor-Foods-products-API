
from fastapi import FastAPI, HTTPException, Query, Response

from products_api.models import (
    Category,
    NewProduct,
    Product,
    ProductUpdate,
    Summary,
)

app = FastAPI(title="Noor Foods Products API")


# Starting products
products: dict[str, Product] = {
    "P101": Product(
        id="P101",
        name="Basmati rice 5kg",
        price=2400,
        category=Category.RICE,
        in_stock=40,
    ),
    "P102": Product(
        id="P102",
        name="Cooking oil 1L",
        price=650,
        category=Category.OIL,
        in_stock=0,
    ),
    "P103": Product(
        id="P103",
        name="Red chilli powder 200g",
        price=320,
        category=Category.SPICES,
        in_stock=120,
    ),
    "P104": Product(
        id="P104",
        name="Sella rice 10kg",
        price=4600,
        category=Category.RICE,
        in_stock=15,
    ),
}

# Next available product number
next_product_number = 105


# Shared function to find a product
def find_product(product_id: str) -> Product:
    product = products.get(product_id)

    if product is None:
        raise HTTPException(
            status_code=404,
            detail=f"Product {product_id} not found",
        )

    return product


# Home route
@app.get("/")
def home():
    return {"message": "Welcome to Noor Foods Products API"}


# Health check
@app.get("/health")
def health_check():
    return {"status": "ok"}


# Get all products with filters
@app.get("/products", response_model=list[Product])
def get_products(
    category: Category | None = None,
    max_price: int | None = Query(default=None, gt=0),
    limit: int = Query(default=10, ge=1),
):
    result = list(products.values())

    if category is not None:
        result = [
            product for product in result
            if product.category == category
        ]

    if max_price is not None:
        result = [
            product for product in result
            if product.price <= max_price
        ]

    return result[:limit]


# Get one product by ID
@app.get("/products/{product_id}", response_model=Product)
def get_product(product_id: str):
    return find_product(product_id)


# Create a new product
@app.post(
    "/products",
    response_model=Product,
    status_code=201,
)
def create_product(product_data: NewProduct):
    global next_product_number

    product_id = f"P{next_product_number}"

    new_product = Product(
        id=product_id,
        **product_data.model_dump(),
    )

    products[product_id] = new_product

    next_product_number += 1

    return new_product


# Update an existing product
@app.patch(
    "/products/{product_id}",
    response_model=Product,
)
def update_product(
    product_id: str,
    product_data: ProductUpdate,
):
    product = find_product(product_id)

    update_data = product_data.model_dump(
        exclude_unset=True,
        exclude_none=True,
    )

    updated_product = product.model_copy(
        update=update_data,
    )

    products[product_id] = updated_product

    return updated_product


# Delete a product
@app.delete(
    "/products/{product_id}",
    status_code=204,
)
def delete_product(product_id: str):
    product = find_product(product_id)

    if product.in_stock > 0:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot delete product {product_id} "
                "because it still has stock."
            ),
        )

    del products[product_id]

    return Response(status_code=204)


# Products summary
@app.get("/summary", response_model=Summary)
def get_summary():
    product_count = len(products)

    stock_value = sum(
        product.price * product.in_stock
        for product in products.values()
    )

    by_category = {}

    for product in products.values():
        category_name = product.category.value

        if category_name not in by_category:
            by_category[category_name] = 0

        by_category[category_name] += 1

    return Summary(
        product_count=product_count,
        stock_value=stock_value,
        by_category=by_category,
    )



