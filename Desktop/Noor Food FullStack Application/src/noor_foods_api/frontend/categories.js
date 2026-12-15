import {
  element,
  fetchAllProducts,
  fetchJSON,
} from "./shared.js";

const categoryList = document.querySelector("#category-list");

function categoryCard(category, count) {
  const link = element("a", "category-link card bg-white");
  link.href = `/frontend/products.html?category_id=${category.category_id}`;

  const imageUrl = category.image_url;
  if (imageUrl) {
    const image = element("img", "category-icon");
    image.src = imageUrl;
    image.alt = "";
    image.loading = "lazy";
    link.append(image);
  } else {
    link.append(
      element("span", "category-icon", category.name.charAt(0).toUpperCase()),
    );
  }

  link.append(
    element("span", "category-name", category.name),
    element(
      "span",
      "category-count",
      `${count} product${count === 1 ? "" : "s"}`,
    ),
  );
  const item = element("li");
  item.append(link);
  return item;
}

async function loadCategories() {
  try {
    const [categories, products] = await Promise.all([
      fetchJSON("/categories"),
      fetchAllProducts(),
    ]);
    const counts = new Map();
    for (const product of products) {
      counts.set(
        product.category_id,
        (counts.get(product.category_id) ?? 0) + 1,
      );
    }

    categoryList.replaceChildren(
      ...categories.map((category) =>
        categoryCard(category, counts.get(category.category_id) ?? 0),
      ),
    );
  } catch (error) {
    console.error("Could not load categories.", error);
    const message = element(
      "li",
      "message error",
      "Could not load categories. Check that the API and database are available, then refresh.",
    );
    categoryList.replaceChildren(message);
  }
}

loadCategories();
