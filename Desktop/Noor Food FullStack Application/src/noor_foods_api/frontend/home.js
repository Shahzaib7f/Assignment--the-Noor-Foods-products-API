import {
  CART_STORAGE_KEY,
  element,
  fetchAllProducts,
  loadSavedCart,
} from "./shared.js?v=2";

const cartLink = document.querySelector("#home-cart-link");
const cartCount = document.querySelector("#home-cart-count");
const cartToggle = document.querySelector("#home-cart-toggle");
const cartButtonCount = document.querySelector("#home-cart-button-count");
const cartPanel = document.querySelector("#home-cart-panel");
const cartItems = document.querySelector("#home-cart-items");
const cartSubtotal = document.querySelector("#home-cart-subtotal");
const cartMessage = document.querySelector("#home-cart-message");

function formatPrice(value) {
  return `Rs ${Number(value).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function updateCartCount() {
  const cart = loadSavedCart();
  const itemCount = [...cart.values()].reduce(
    (total, quantity) => total + quantity,
    0,
  );
  cartCount.textContent = String(itemCount);
  cartButtonCount.textContent = `${itemCount} ${itemCount === 1 ? "item" : "items"}`;
  cartLink.setAttribute("aria-label", `Open cart with ${itemCount} items`);
}

function showCartMessage(message, isError = false) {
  cartMessage.textContent = message;
  cartMessage.classList.toggle("error", isError);
  cartMessage.hidden = false;
}

async function renderCartPreview() {
  const cart = loadSavedCart();
  cartMessage.hidden = true;
  cartSubtotal.textContent = formatPrice(0);

  if (cart.size === 0) {
    const emptyMessage = element("li", "home-cart-empty");
    emptyMessage.append(element("p", "", "Your cart is empty."));
    const browseLink = element("a", "docs-link", "Browse products");
    browseLink.href = "/frontend/products.html";
    emptyMessage.append(browseLink);
    cartItems.replaceChildren(emptyMessage);
    return;
  }

  cartItems.replaceChildren(
    element("li", "message", "Loading your saved cart..."),
  );
  try {
    const products = await fetchAllProducts();
    const productsById = new Map(
      products.map((product) => [product.product_id, product]),
    );
    const entries = [...cart.entries()]
      .map(([productId, quantity]) => ({
        product: productsById.get(productId),
        quantity,
      }))
      .filter((entry) => entry.product !== undefined);
    let subtotal = 0;

    cartItems.replaceChildren(
      ...entries.map(({ product, quantity }) => {
        const row = element("li", "home-cart-preview-item");
        const description = element("div", "home-cart-preview-description");
        description.append(
          element("strong", "", product.name),
          element(
            "span",
            "",
            `${quantity} × ${formatPrice(product.unit_price)} each`,
          ),
        );
        const lineTotal = Number(product.unit_price) * quantity;
        subtotal += lineTotal;
        row.append(
          description,
          element("strong", "home-cart-preview-total", formatPrice(lineTotal)),
        );
        return row;
      }),
    );
    cartSubtotal.textContent = formatPrice(subtotal);

    if (entries.length < cart.size) {
      showCartMessage(
        "Some saved items are no longer available. Review your cart to update it.",
        true,
      );
    }
  } catch (error) {
    console.error("Could not load the homepage cart preview.", error);
    cartItems.replaceChildren(
      element("li", "message error", "Could not load cart items."),
    );
    showCartMessage(
      "Open the full cart to retry loading your saved items.",
      true,
    );
  }
}

updateCartCount();
window.addEventListener("pageshow", () => {
  updateCartCount();
  if (!cartPanel.hidden) renderCartPreview();
});
cartToggle.addEventListener("click", async () => {
  const isOpening = cartPanel.hidden;
  cartPanel.hidden = !isOpening;
  cartToggle.setAttribute("aria-expanded", String(isOpening));
  if (isOpening) {
    await renderCartPreview();
    cartPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === CART_STORAGE_KEY || event.key === null) {
    updateCartCount();
    if (!cartPanel.hidden) renderCartPreview();
  }
});
