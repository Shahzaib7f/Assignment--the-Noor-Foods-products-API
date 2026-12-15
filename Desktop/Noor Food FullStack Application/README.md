# Noor Food FullStack Application

Noor Food FullStack is a grocery storefront and management app built with FastAPI,
PostgreSQL, and a static HTML/CSS/JavaScript frontend. The FastAPI application serves
the home page at `/`, with separate category, product, and order pages under
`/frontend/`. The API documentation is at `/docs`.
Categories and products both have an optional `image_url` column. The category image is
used as the product image when a product has no specific image. Category photos cover
rice, flour, cooking oil, spices, lentils, tea, dairy, snacks, beverages, household, and
frozen food. Honey products use a honey photo. Product-specific photos can be added under
`src/noor_foods_api/frontend/images/products/` using each product SKU as the filename.

## Project structure

```text
.
├── src/noor_foods_api/
│   ├── main.py             # FastAPI app and frontend serving
│   ├── routers/            # Category, product, and order endpoints
│   ├── models.py           # Database and request/response models
│   ├── crud.py              # Database operations
│   ├── database.py          # PostgreSQL engine and sessions
│   ├── dependencies.py      # Shared request dependencies
│   └── frontend/            # HTML pages, JavaScript, CSS, and images
├── alembic/versions/        # Database schema migrations
├── tests/                   # Automated tests
├── pyproject.toml           # Project and dependency configuration
├── uv.lock                  # Locked dependency versions
└── README.md
```

## Run locally

Set `DATABASE_URL` to a PostgreSQL connection string for the Noor Food FullStack Application database, then apply
the migrations and start the application:

```powershell
uv run alembic current
uv run alembic upgrade head
uv run uvicorn --app-dir src noor_foods_api.main:app --host 127.0.0.1 --port 8001 --reload
```

Open <http://127.0.0.1:8001/> for the home page. The category, product, and order pages
are available at `/frontend/categories.html`, `/frontend/products.html`, and
`/frontend/orders.html`. API endpoints remain available under `/products`,
`/categories`, and `/orders`; order endpoints are restricted to loopback clients.
The products page supports listing, creating, editing, and deleting products, as well as
adding items to a cart and placing a local order. Checkout creates or updates the customer
by email, records the item prices, and deducts stock in the same database transaction.
The cart is saved in the browser, and the homepage cart icon shows its item count and opens
the saved cart. A large homepage Add to cart button opens a preview of saved items and the
subtotal; its checkout link opens the full cart on the products page. The delivery fee is
currently zero. Deleting a product removes it from the catalog while retaining it in order history.
Product attributes remain visible under More product details and are preserved by the
API, but they are not editable from the product catalogue form.

## Tests

Run the automated unit tests with:

```powershell
uv run python -m unittest discover -s tests -v
```

## Frontend styling

The static pages use Tailwind CSS v4 and DaisyUI v5 from their CDN links in
`src/noor_foods_api/frontend/index.html`, `categories.html`, `products.html`, and
`orders.html`. The same pages set DaisyUI's light theme and load `styles.css` after the
framework styles. Existing layout rules in `styles.css` deliberately remain in place
for page-specific spacing and responsive behavior; Tailwind utilities and DaisyUI
components provide the shared theme and controls without changing the existing layout.
The CDN setup requires an internet connection in the browser.

## Orders dashboard

The order dashboard and `/orders` API are available without sign-in for local use.
They are restricted to loopback clients and show order IDs, customer IDs, and item
details. Run the server on `127.0.0.1`; do not bind it to a network interface or deploy
this unauthenticated dashboard publicly. Add authentication before any remote deployment.

## Database migrations

Alembic is configured in `alembic.ini`; it points to `alembic/`. Its runtime setup is
in `alembic/env.py`: that file reads the database URL from application settings, imports
the SQLModel classes in `src/noor_foods_api/models.py`, and exposes their metadata for
revision generation. Each file in `alembic/versions/` is one revision. `revision` and
`down_revision` link revisions into order, `upgrade()` applies the change, and
`downgrade()` reverses it.

The current revision chain is:

1. `e1ec91c74a0f` — historical rider-shift schema adjustment.
2. `f4410cc9811c` — adds rider-shift notes.
3. `4b7080453afa` — limits rider-shift notes to 200 characters.
4. `11c9f71948d6` — adds `products.image_url`.
5. `bb273b5aa9ea` and `a3bdb017bec3` — populate product image paths.
6. `cf0415dd5b3a` — adds `categories.image_url` and fills known category paths.
7. `d08a51b961bc` — adds the `products.is_deleted` soft-delete flag.

Run `uv run alembic current` to see the database revision and `uv run alembic heads` to
see the latest revision. Apply pending revisions with `uv run alembic upgrade head`.
For a future schema change, update the SQLModel first, generate a revision with
`uv run alembic revision --autogenerate -m "describe the schema change"`, then review
the generated `upgrade()` and `downgrade()` operations before applying it. To revert
the most recent revision, use `uv run alembic downgrade -1` after confirming the
downgrade is safe for the data.

This migration history upgrades a pre-existing Noor Food FullStack Application schema; it is not a clean
database bootstrap. The earliest tracked revision is an adjustment to an existing
`rider_shifts` table, not a script that creates every application table. Apply it only
to a database whose starting schema matches that history, and back up production data
before applying schema changes.
