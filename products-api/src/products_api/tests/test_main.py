
from copy import deepcopy
import importlib

import pytest
from fastapi.testclient import TestClient


# Import the actual main.py module
main = importlib.import_module("products_api.main")

app = main.app
client = TestClient(app)

# Save the original product data
INITIAL_PRODUCTS = deepcopy(main.products)
INITIAL_NEXT_NUMBER = main.next_product_number


# Reset products before every test
@pytest.fixture(autouse=True)
def reset_products():
    main.products.clear()
    main.products.update(deepcopy(INITIAL_PRODUCTS))
    main.next_product_number = INITIAL_NEXT_NUMBER

    yield

    main.products.clear()
    main.products.update(deepcopy(INITIAL_PRODUCTS))
    main.next_product_number = INITIAL_NEXT_NUMBER


# Helper to create a product for independent tests
def create_test_product(
    name="Test product",
    price=100,
    category="flour",
    in_stock=0,
):
    return client.post(
        "/products",
        json={
            "name": name,
            "price": price,
            "category": category,
            "in_stock": in_stock,
        },
    )


# 1. Test home route
def test_home():
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["message"] == (
        "Welcome to Noor Foods Products API"
    )


# 2. Test health check
def test_health():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


# 3. Test getting all products
def test_get_all_products():
    response = client.get("/products")

    assert response.status_code == 200
    assert len(response.json()) == 4


# 4. Test filtering by category
def test_filter_by_category():
    response = client.get("/products?category=rice")

    assert response.status_code == 200
    assert len(response.json()) == 2


# 5. Test filtering by maximum price
def test_filter_by_max_price():
    response = client.get("/products?max_price=1000")

    assert response.status_code == 200

    for product in response.json():
        assert product["price"] <= 1000


# 6. Test combined filters
def test_combined_filters():
    response = client.get(
        "/products?category=rice&max_price=3000"
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["id"] == "P101"


# 7. Test invalid category
def test_invalid_category():
    response = client.get("/products?category=sugar")

    assert response.status_code == 422


# 8. Test getting one product
def test_get_one_product():
    response = client.get("/products/P103")

    assert response.status_code == 200
    assert response.json()["name"] == "Red chilli powder 200g"


# 9. Test GET product not found
def test_get_product_not_found():
    response = client.get("/products/P999")

    assert response.status_code == 404
    assert "P999" in response.json()["detail"]


# 10. Test creating a product
def test_create_product():
    response = create_test_product(
        name="Chakki atta 10kg",
        price=1800,
    )

    assert response.status_code == 201
    assert response.json()["id"] == "P105"
    assert response.json()["in_stock"] == 0


# 11. Test invalid product price
def test_create_invalid_price():
    response = client.post(
        "/products",
        json={
            "name": "Test rice",
            "price": -100,
            "category": "rice",
            "in_stock": 10,
        },
    )

    assert response.status_code == 422


# 12. Test invalid stock quantity
def test_create_invalid_stock():
    response = client.post(
        "/products",
        json={
            "name": "Test rice",
            "price": 100,
            "category": "rice",
            "in_stock": -5,
        },
    )

    assert response.status_code == 422


# 13. Test updating only the price
def test_patch_product():
    created = create_test_product(
        name="Patch test",
        price=200,
        in_stock=10,
    )

    product_id = created.json()["id"]

    response = client.patch(
        f"/products/{product_id}",
        json={"price": 350},
    )

    assert response.status_code == 200
    assert response.json()["price"] == 350
    assert response.json()["name"] == "Patch test"
    assert response.json()["in_stock"] == 10


# 14. Test invalid stock update
def test_patch_invalid_stock():
    created = create_test_product(
        name="Stock test",
        price=200,
        in_stock=10,
    )

    product_id = created.json()["id"]

    response = client.patch(
        f"/products/{product_id}",
        json={"in_stock": -5},
    )

    assert response.status_code == 422

    unchanged = client.get(f"/products/{product_id}")

    assert unchanged.json()["in_stock"] == 10


# 15. Test PATCH product not found
def test_patch_product_not_found():
    response = client.patch(
        "/products/P999",
        json={"price": 350},
    )

    assert response.status_code == 404
    assert "P999" in response.json()["detail"]


# 16. Test DELETE product with zero stock
def test_delete_product():
    created = create_test_product(
        name="Delete test",
        price=100,
        in_stock=0,
    )

    product_id = created.json()["id"]

    response = client.delete(f"/products/{product_id}")

    assert response.status_code == 204

    missing = client.get(f"/products/{product_id}")

    assert missing.status_code == 404


# 17. Test DELETE product with stock
def test_delete_product_with_stock():
    created = create_test_product(
        name="Stock conflict test",
        price=100,
        in_stock=5,
    )

    product_id = created.json()["id"]

    response = client.delete(f"/products/{product_id}")

    assert response.status_code == 409
    assert "stock" in response.json()["detail"].lower()

    still_exists = client.get(f"/products/{product_id}")

    assert still_exists.status_code == 200


# 18. Test DELETE product not found
def test_delete_product_not_found():
    response = client.delete("/products/P999")

    assert response.status_code == 404
    assert "P999" in response.json()["detail"]


# 19. Test summary
def test_summary():
    response = client.get("/summary")

    assert response.status_code == 200

    assert response.json() == {
        "product_count": 4,
        "stock_value": 203400,
        "by_category": {
            "rice": 2,
            "oil": 1,
            "spices": 1,
        },
    }
