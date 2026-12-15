export const CART_STORAGE_KEY = "noor-foods-cart";

export function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

export function loadSavedCart() {
  try {
    const stored = localStorage.getItem(CART_STORAGE_KEY);
    if (stored === null) return new Map();

    const entries = JSON.parse(stored);
    const isValid = Array.isArray(entries) && entries.every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        Number.isSafeInteger(entry[0]) &&
        entry[0] > 0 &&
        Number.isSafeInteger(entry[1]) &&
        entry[1] > 0,
    );
    if (!isValid) throw new Error("Saved cart data has an invalid format.");
    return new Map(entries);
  } catch (error) {
    console.error("Could not load the saved cart.", error);
    return new Map();
  }
}

export function saveCart(cart) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([...cart.entries()]));
    return true;
  } catch (error) {
    console.error("Could not save the cart in this browser.", error);
    return false;
  }
}

export async function fetchJSON(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
}

export async function fetchAllProducts() {
  const products = [];
  const pageSize = 100;

  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchJSON(
      `/products?limit=${pageSize}&offset=${offset}`,
    );
    products.push(...page);
    if (page.length < pageSize) return products;
  }
}
