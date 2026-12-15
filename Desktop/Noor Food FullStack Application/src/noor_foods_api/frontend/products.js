import {
  element,
  fetchAllProducts,
  fetchJSON,
  loadSavedCart,
  saveCart,
} from "./shared.js?v=2";

const productList = document.querySelector("#product-list");
const searchInput = document.querySelector("#search");
const categoryFilter = document.querySelector("#category-filter");
const resultCount = document.querySelector("#result-count");
const productEditor = document.querySelector("#product-editor");
const productForm = document.querySelector("#product-form");
const productFormTitle = document.querySelector("#product-form-title");
const productFormError = document.querySelector("#product-form-error");
const addProductButton = document.querySelector("#add-product-button");
const cancelProductButton = document.querySelector("#cancel-product-button");
const saveProductButton = document.querySelector("#save-product-button");
const cartToggleButton = document.querySelector("#cart-toggle-button");
const cartItemCount = document.querySelector("#cart-item-count");
const shoppingCart = document.querySelector("#shopping-cart");
const cartCloseButton = document.querySelector("#cart-close-button");
const cartFeedback = document.querySelector("#cart-feedback");
const cartItems = document.querySelector("#cart-items");
const cartSubtotal = document.querySelector("#cart-subtotal");
const checkoutForm = document.querySelector("#checkout-form");
const checkoutNameInput = document.querySelector("#checkout-name");
const checkoutEmailInput = document.querySelector("#checkout-email");
const checkoutPhoneInput = document.querySelector("#checkout-phone");
const checkoutCityInput = document.querySelector("#checkout-city");
const checkoutMessage = document.querySelector("#checkout-message");
const placeOrderButton = document.querySelector("#place-order-button");
const skuInput = document.querySelector("#product-sku");
const nameInput = document.querySelector("#product-name");
const productCategoryInput = document.querySelector("#product-category");
const supplierInput = document.querySelector("#product-supplier");
const priceInput = document.querySelector("#product-price");
const stockInput = document.querySelector("#product-stock");
const discontinuedInput = document.querySelector("#product-discontinued");
const initialCategoryId = new URLSearchParams(location.search).get("category_id");
const openCartOnLoad = new URLSearchParams(location.search).get("cart") === "open";

let products = [];
let categoriesById = new Map();
let editingProductId = null;
let isPlacingOrder = false;
let productsLoaded = false;
let productsLoadFailed = false;
const cart = loadSavedCart();

function formatPrice(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `Rs ${amount.toLocaleString("en-PK", { minimumFractionDigits: 2 })}`
    : "Price unavailable";
}

function persistCartState() {
  if (!saveCart(cart)) {
    cartFeedback.textContent =
      "Cart changes could not be saved for your next visit in this browser.";
    return false;
  }
  return true;
}

function reconcileCartWithStock() {
  let changed = false;
  for (const [productId, quantity] of cart) {
    const product = products.find((item) => item.product_id === productId);
    if (!product || product.is_discontinued || product.stock_quantity <= 0) {
      cart.delete(productId);
      changed = true;
    } else if (quantity > product.stock_quantity) {
      cart.set(productId, product.stock_quantity);
      changed = true;
    }
  }
  if (changed) {
    if (persistCartState()) {
      cartFeedback.textContent = "Your cart was adjusted to match current stock.";
    }
  }
}

function showCheckoutMessage(message, type) {
  checkoutMessage.textContent = message;
  checkoutMessage.classList.toggle("success", type === "success");
  checkoutMessage.classList.toggle("error", type === "error");
  checkoutMessage.setAttribute("role", type === "error" ? "alert" : "status");
  checkoutMessage.hidden = false;
}

function cartItem(product, quantity) {
  const item = element("li", "cart-item");
  const main = element("div", "cart-item-main");
  main.append(
    element("h3", "", product.name),
    element("p", "cart-item-meta", `${product.sku} · ${formatPrice(product.unit_price)} each`),
  );

  const controls = element("div", "cart-item-controls");
  const decreaseButton = element("button", "quantity-button", "−");
  decreaseButton.type = "button";
  decreaseButton.setAttribute("aria-label", `Decrease ${product.name} quantity`);
  decreaseButton.addEventListener("click", () => {
    if (quantity === 1) {
      cart.delete(product.product_id);
    } else {
      cart.set(product.product_id, quantity - 1);
    }
    persistCartState();
    renderCart();
  });

  const quantityLabel = element("span", "cart-quantity", String(quantity));
  const increaseButton = element("button", "quantity-button", "+");
  increaseButton.type = "button";
  increaseButton.disabled = quantity >= product.stock_quantity;
  increaseButton.setAttribute("aria-label", `Increase ${product.name} quantity`);
  increaseButton.addEventListener("click", () => {
    if (quantity >= product.stock_quantity) {
      cartFeedback.textContent = `Only ${product.stock_quantity} of ${product.name} are in stock.`;
      return;
    }
    cart.set(product.product_id, quantity + 1);
    persistCartState();
    renderCart();
  });
  controls.append(decreaseButton, quantityLabel, increaseButton);

  const total = element(
    "strong",
    "cart-line-total",
    formatPrice(Number(product.unit_price) * quantity),
  );
  const removeButton = element("button", "cart-remove-button", "Remove");
  removeButton.type = "button";
  removeButton.setAttribute("aria-label", `Remove ${product.name} from cart`);
  removeButton.addEventListener("click", () => {
    cart.delete(product.product_id);
    persistCartState();
    renderCart();
  });

  const itemActions = element("div", "cart-item-actions");
  itemActions.append(controls, total, removeButton);
  item.append(main, itemActions);
  return item;
}

function renderCart() {
  const entries = [...cart.entries()]
    .map(([productId, quantity]) => ({
      product: products.find((item) => item.product_id === productId),
      quantity,
    }))
    .filter((entry) => entry.product !== undefined);
  const itemCount = [...cart.values()].reduce((sum, quantity) => sum + quantity, 0);
  const subtotal = entries.reduce(
    (sum, entry) =>
      sum + Number(entry.product.unit_price) * entry.quantity,
    0,
  );

  cartItemCount.textContent = String(itemCount);
  cartToggleButton.setAttribute("aria-label", `Open cart with ${itemCount} items`);
  cartSubtotal.textContent = formatPrice(subtotal);
  if (entries.length) {
    cartItems.replaceChildren(
      ...entries.map((entry) => cartItem(entry.product, entry.quantity)),
    );
  } else if (!productsLoaded && cart.size > 0) {
    cartItems.replaceChildren(element("li", "message", "Loading saved cart items..."));
  } else if (productsLoadFailed && cart.size > 0) {
    cartItems.replaceChildren(
      element("li", "message error", "Could not load your saved cart items. Please refresh."),
    );
  } else {
    cartItems.replaceChildren(
      element("li", "message", "Your cart is empty. Add a product to get started."),
    );
  }
  placeOrderButton.disabled = entries.length === 0 || !checkoutCityInput.value;
}

function addToCart(product) {
  const quantity = cart.get(product.product_id) ?? 0;
  if (product.is_discontinued || product.stock_quantity <= quantity) {
    cartFeedback.textContent = `${product.name} is not available in that quantity.`;
    return;
  }
  cart.set(product.product_id, quantity + 1);
  cartFeedback.textContent = persistCartState()
    ? `${product.name} added to your cart.`
    : "Product added, but this browser could not save the cart.";
  renderCart();
}

async function loadCities() {
  try {
    const cities = await fetchJSON("/orders/checkout/cities");
    checkoutCityInput.replaceChildren(
      element("option", "", "Choose a delivery city"),
    );
    checkoutCityInput.options[0].value = "";
    for (const city of cities) {
      const option = element("option", "", `${city.name}, ${city.province}`);
      option.value = String(city.city_id);
      checkoutCityInput.append(option);
    }
    checkoutCityInput.disabled = cities.length === 0;
    if (cities.length === 0) {
      showCheckoutMessage("No delivery cities are available for checkout.", "error");
    }
    renderCart();
  } catch (error) {
    console.error("Could not load delivery cities.", error);
    checkoutCityInput.disabled = true;
    showCheckoutMessage(
      "Could not load delivery cities. Check that the API is available, then refresh.",
      "error",
    );
  }
}

async function orderResponseError(response) {
  let message = `Order failed with status ${response.status}.`;
  try {
    const body = await response.json();
    if (typeof body.detail === "string") {
      message = body.detail;
    } else if (Array.isArray(body.detail)) {
      message = body.detail.map((item) => item.msg).join("; ");
    }
  } catch {
    // Keep the HTTP status message when the response is not JSON.
  }
  return message;
}

async function placeOrder(event) {
  event.preventDefault();
  if (isPlacingOrder) return;
  if (cart.size === 0) {
    showCheckoutMessage("Add at least one product before placing an order.", "error");
    return;
  }

  const orderedItems = [...cart.entries()];
  const payload = {
    customer: {
      full_name: checkoutNameInput.value.trim(),
      email: checkoutEmailInput.value.trim(),
      phone: checkoutPhoneInput.value.trim() || null,
      city_id: Number(checkoutCityInput.value),
    },
    items: orderedItems.map(([product_id, quantity]) => ({
      product_id,
      quantity,
    })),
  };

  isPlacingOrder = true;
  placeOrderButton.disabled = true;
  placeOrderButton.textContent = "Placing order...";
  checkoutForm.setAttribute("aria-busy", "true");
  checkoutMessage.hidden = true;
  try {
    const response = await fetch("/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(await orderResponseError(response));
    }

    const order = await response.json();
    const quantities = new Map(orderedItems);
    products = products.map((product) => ({
      ...product,
      stock_quantity:
        product.stock_quantity - (quantities.get(product.product_id) ?? 0),
    }));
    cart.clear();
    const cartSaved = persistCartState();
    checkoutForm.reset();
    checkoutCityInput.value = "";
    cartFeedback.textContent = "";
    renderProducts();
    renderCart();
    showCheckoutMessage(
      cartSaved
        ? `Order #${order.order_id} was placed successfully.`
        : `Order #${order.order_id} was placed, but the saved cart could not be cleared.`,
      "success",
    );
  } catch (error) {
    console.error("Could not place order.", error);
    showCheckoutMessage(error.message || "Could not place this order.", "error");
  } finally {
    isPlacingOrder = false;
    checkoutForm.removeAttribute("aria-busy");
    placeOrderButton.textContent = "Place order";
    renderCart();
  }
}

function stockStatus(product) {
  if (product.is_discontinued) return ["Discontinued", "discontinued"];
  if (product.stock_quantity === 0) return ["Out of stock", "out"];
  if (product.stock_quantity < 50) {
    return [`Low stock · ${product.stock_quantity} left`, "low"];
  }
  return [`In stock · ${product.stock_quantity}`, ""];
}

function imagePath(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `/frontend/${path.replace(/^\/frontend\//, "").replace(/^\/+/, "")}`;
}

function imagePlaceholder(name) {
  const placeholder = element(
    "div",
    "image-placeholder",
    (name || "?").trim().charAt(0).toUpperCase() || "?",
  );
  placeholder.setAttribute("role", "img");
  placeholder.setAttribute("aria-label", `${name || "Product"} image unavailable`);
  return placeholder;
}

function detail(label, value, className = "") {
  const row = element("div");
  row.append(element("dt", "", label), element("dd", className, value));
  return row;
}

function showProductForm(product = null) {
  productForm.reset();
  editingProductId = product?.product_id ?? null;
  productFormTitle.textContent = editingProductId === null
    ? "Add product"
    : `Edit ${product.name}`;
  saveProductButton.textContent = editingProductId === null
    ? "Create product"
    : "Save changes";
  skuInput.disabled = editingProductId !== null;
  skuInput.value = product?.sku ?? "";
  nameInput.value = product?.name ?? "";
  productCategoryInput.value = product?.category_id
    ? String(product.category_id)
    : "";
  supplierInput.value = product?.supplier_id ?? "";
  priceInput.value = product?.unit_price ?? "";
  stockInput.value = product?.stock_quantity ?? 0;
  discontinuedInput.checked = product?.is_discontinued ?? false;
  productFormError.textContent = "";
  productFormError.hidden = true;
  productEditor.hidden = false;
  (editingProductId === null ? skuInput : nameInput).focus();
  productEditor.scrollIntoView({ behavior: "smooth", block: "start" });
}

function hideProductForm() {
  productForm.reset();
  editingProductId = null;
  productFormError.textContent = "";
  productFormError.hidden = true;
  productEditor.hidden = true;
  addProductButton.focus();
}

function showProductFormError(message) {
  productFormError.textContent = message;
  productFormError.hidden = false;
}

async function responseError(response) {
  let message = `Request failed with status ${response.status}.`;
  try {
    const body = await response.json();
    if (typeof body.detail === "string") {
      message = body.detail;
    } else if (Array.isArray(body.detail)) {
      message = body.detail
        .map((item) => `${item.loc.join(".")}: ${item.msg}`)
        .join("; ");
    }
  } catch {
    // Keep the HTTP status message when the response is not JSON.
  }
  return message;
}

async function saveProduct(event) {
  event.preventDefault();
  productFormError.hidden = true;

  const isEditing = editingProductId !== null;
  const payload = {
    name: nameInput.value.trim(),
    category_id: Number(productCategoryInput.value),
    supplier_id: Number(supplierInput.value),
    unit_price: Number(priceInput.value),
    stock_quantity: Number(stockInput.value),
    is_discontinued: discontinuedInput.checked,
  };
  if (!isEditing) payload.sku = skuInput.value.trim();

  saveProductButton.disabled = true;
  saveProductButton.textContent = isEditing ? "Saving..." : "Creating...";
  try {
    const response = await fetch(
      isEditing ? `/products/${editingProductId}` : "/products",
      {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    if (!response.ok) throw new Error(await responseError(response));

    const savedProduct = await response.json();
    if (isEditing) {
      products = products.map((product) =>
        product.product_id === savedProduct.product_id ? savedProduct : product,
      );
    } else {
      products = [savedProduct, ...products];
    }
    reconcileCartWithStock();
    hideProductForm();
    renderProducts();
    renderCart();
  } catch (error) {
    console.error("Could not save product.", error);
    showProductFormError(error.message || "Could not save this product.");
  } finally {
    saveProductButton.disabled = false;
    saveProductButton.textContent = isEditing ? "Save changes" : "Create product";
  }
}

async function deleteProduct(product, button) {
  const confirmed = window.confirm(
    `Delete "${product.name}" (${product.sku})? This cannot be undone.`,
  );
  if (!confirmed) return;

  button.disabled = true;
  button.textContent = "Deleting...";

  try {
    const response = await fetch(`/products/${product.product_id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      let detail = `Deletion failed with status ${response.status}.`;
      try {
        const body = await response.json();
        if (body.detail) detail = body.detail;
      } catch {
        // The response may not contain JSON.
      }
      throw new Error(detail);
    }

    products = products.filter(
      (item) => item.product_id !== product.product_id,
    );
    if (cart.delete(product.product_id)) {
      persistCartState();
      cartFeedback.textContent = `${product.name} was removed from your cart.`;
      renderCart();
    }
    renderProducts();
  } catch (error) {
    console.error("Could not delete product.", error);
    window.alert(error.message || "Could not delete this product.");
    button.disabled = false;
    button.textContent = "Delete";
  }
}

function productCard(product) {
  const category = categoriesById.get(product.category_id);
  const categoryName = category?.name ?? "Uncategorized";
  const url = product.image_url || category?.image_url;
  const image = url
    ? element("img", "product-image")
    : imagePlaceholder(product.name);

  if (url) {
    image.src = imagePath(url);
    image.alt = `${product.name || "Product"} product image`;
    image.loading = "lazy";
    image.addEventListener(
      "error",
      () => image.replaceWith(imagePlaceholder(product.name)),
      { once: true },
    );
  }

  const [stockLabel, stockClass] = stockStatus(product);
  const details = element("dl", "product-meta");
  details.append(
    detail("SKU", product.sku || "Not set"),
    detail("Category", categoryName),
    detail("Stock", stockLabel, `stock ${stockClass}`.trim()),
    detail("Added", product.added_on || "Date unavailable"),
  );

  const content = element("div", "product-content");
  content.append(
    element("h3", "product-title", product.name || "Unnamed product"),
    element("p", "price", formatPrice(product.unit_price)),
    details,
  );

  if (product.attributes && Object.keys(product.attributes).length) {
    const attributes = element("details", "attributes");
    const values = element("pre", "", JSON.stringify(product.attributes, null, 2));
    attributes.append(element("summary", "", "More product details"), values);
    content.append(attributes);
  }

  const deleteButton = element(
    "button",
    "delete-product-button btn btn-error btn-outline",
    "Delete",
  );
  deleteButton.type = "button";
  deleteButton.setAttribute(
    "aria-label",
    `Delete ${product.name || "unnamed product"} (${product.sku || "no SKU"})`,
  );
  deleteButton.addEventListener("click", () =>
    deleteProduct(product, deleteButton),
  );
  const editButton = element(
    "button",
    "button button-secondary btn btn-outline",
    "Edit",
  );
  editButton.type = "button";
  editButton.setAttribute("aria-label", `Edit ${product.name || "unnamed product"}`);
  editButton.addEventListener("click", () => showProductForm(product));
  const actions = element("div", "product-actions");
  actions.append(editButton, deleteButton);
  const addToCartButton = element("button", "button add-to-cart-button", "Add to cart");
  addToCartButton.type = "button";
  addToCartButton.disabled =
    product.is_discontinued || product.stock_quantity <= 0;
  addToCartButton.addEventListener("click", () => addToCart(product));
  content.append(actions, addToCartButton);

  const card = element("li", "product-card card bg-white");
  card.append(image, content);
  return card;
}

function renderProducts() {
  const query = searchInput.value.trim().toLowerCase();
  const categoryId = categoryFilter.value;
  const visible = products.filter((product) => {
    const categoryName = categoriesById.get(product.category_id)?.name ?? "";
    const matchesText = `${product.name} ${product.sku} ${categoryName}`
      .toLowerCase()
      .includes(query);
    return matchesText && (!categoryId || String(product.category_id) === categoryId);
  });

  resultCount.textContent = `${visible.length} product${visible.length === 1 ? "" : "s"}`;
  if (visible.length) {
    productList.replaceChildren(...visible.map(productCard));
    return;
  }

  productList.replaceChildren(
    element(
      "li",
      "message",
      products.length ? "No products match your search." : "No products are available yet.",
    ),
  );
}

async function loadProducts() {
  try {
    const [categories, loadedProducts] = await Promise.all([
      fetchJSON("/categories"),
      fetchAllProducts(),
    ]);
    categoriesById = new Map(
      categories.map((category) => [category.category_id, category]),
    );
    categoryFilter.append(
      ...categories.map((category) => {
        const option = element("option", "", category.name);
        option.value = category.category_id;
        return option;
      }),
    );
    productCategoryInput.append(
      ...categories.map((category) => {
        const option = element("option", "", category.name);
        option.value = category.category_id;
        return option;
      }),
    );
    if (categoriesById.has(Number(initialCategoryId))) {
      categoryFilter.value = initialCategoryId;
    }

    products = loadedProducts;
    productsLoaded = true;
    reconcileCartWithStock();
    renderProducts();
    renderCart();
  } catch (error) {
    console.error("Could not load the product catalog.", error);
    productsLoaded = true;
    productsLoadFailed = true;
    resultCount.textContent = "";
    renderCart();
    productList.replaceChildren(
      element(
        "li",
        "message error",
        "Could not load products. Check that the API and database are available, then refresh.",
      ),
    );
  }
}

addProductButton.addEventListener("click", () => showProductForm());
cancelProductButton.addEventListener("click", hideProductForm);
productForm.addEventListener("submit", saveProduct);
searchInput.addEventListener("input", renderProducts);
categoryFilter.addEventListener("change", renderProducts);
cartToggleButton.addEventListener("click", () => {
  if (shoppingCart.hidden) openShoppingCart();
  else closeShoppingCart();
});
function openShoppingCart() {
  shoppingCart.hidden = false;
  cartToggleButton.setAttribute("aria-expanded", "true");
  shoppingCart.scrollIntoView({ behavior: "smooth", block: "start" });
}
function closeShoppingCart() {
  shoppingCart.hidden = true;
  cartToggleButton.setAttribute("aria-expanded", "false");
  cartToggleButton.focus();
}
cartCloseButton.addEventListener("click", closeShoppingCart);
checkoutForm.addEventListener("submit", placeOrder);
checkoutCityInput.addEventListener("change", renderCart);
loadProducts();
loadCities();
if (openCartOnLoad) openShoppingCart();
