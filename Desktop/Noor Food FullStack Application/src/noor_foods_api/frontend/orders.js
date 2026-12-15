import { element } from "./shared.js";

const ordersList = document.querySelector("#orders-list");
const ordersCount = document.querySelector("#orders-count");
const ordersError = document.querySelector("#orders-error");
const statusFilter = document.querySelector("#order-status");
const previousButton = document.querySelector("#previous-page");
const nextButton = document.querySelector("#next-page");
const detailsPanel = document.querySelector("#order-details");

const pageSize = 20;
let currentOffset = 0;

function loadingIndicator(message) {
  const status = element("div", "loading-status");
  status.setAttribute("role", "status");

  const spinner = element("span", "loading-spinner");
  spinner.setAttribute("aria-hidden", "true");
  status.append(spinner, element("span", "", message));
  return status;
}

function showOrdersLoading() {
  const row = element("tr");
  const cell = element("td");
  cell.colSpan = 7;
  cell.append(loadingIndicator("Loading orders..."));
  row.append(cell);
  ordersList.replaceChildren(row);
  ordersList.setAttribute("aria-busy", "true");
  ordersCount.textContent = "Loading orders...";
  previousButton.disabled = true;
  nextButton.disabled = true;
  ordersError.hidden = true;
}

async function requestJSON(url) {
  const response = await fetch(url);
  if (!response.ok) {
    if (response.status === 403) {
      throw new Error("The orders dashboard is available only on this computer.");
    }
    throw new Error(`Order request failed with status ${response.status}.`);
  }
  return response.json();
}

function formatPrice(value) {
  return `Rs ${Number(value).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value) {
  return new Date(value).toLocaleString();
}

function orderRow(order) {
  const row = element("tr");
  row.append(
    element("td", "order-number", `#${order.order_id}`),
    element("td", "", formatDate(order.ordered_at)),
    element("td", "", String(order.customer_id)),
  );
  const status = order.status.replaceAll("_", " ");
  const statusCell = element("td");
  statusCell.append(
    element("span", `order-status-badge ${order.status}`, status),
  );
  row.append(
    statusCell,
    element("td", "", String(order.item_count)),
    element("td", "order-total", formatPrice(order.total)),
  );

  const detailsCell = element("td");
  const button = element(
    "button",
    "button button-secondary btn btn-outline",
    "View",
  );
  button.type = "button";
  button.addEventListener("click", () => loadOrderDetails(order.order_id));
  detailsCell.append(button);
  row.append(detailsCell);
  return row;
}

function renderOrders(page) {
  ordersList.removeAttribute("aria-busy");
  if (page.orders.length) {
    ordersList.replaceChildren(...page.orders.map(orderRow));
  } else {
    const row = element("tr");
    const cell = element("td", "", "No orders match this status.");
    cell.colSpan = 7;
    row.append(cell);
    ordersList.replaceChildren(row);
  }
  ordersCount.textContent = page.total_orders
    ? `Showing ${page.offset + 1}–${page.offset + page.orders.length} of ${page.total_orders} orders`
    : "No orders found.";
  previousButton.disabled = page.offset === 0;
  nextButton.disabled = page.offset + page.limit >= page.total_orders;
}

async function loadOrders(offset) {
  showOrdersLoading();
  const params = new URLSearchParams({
    limit: String(pageSize),
    offset: String(offset),
  });
  if (statusFilter.value) params.set("status", statusFilter.value);

  const page = await requestJSON(`/orders?${params}`);
  currentOffset = offset;
  ordersError.hidden = true;
  renderOrders(page);
}

async function refreshOrders(offset = currentOffset) {
  try {
    await loadOrders(offset);
  } catch (error) {
    const row = element("tr");
    const cell = element("td", "", "Orders could not be loaded.");
    cell.colSpan = 7;
    row.append(cell);
    ordersList.replaceChildren(row);
    ordersList.removeAttribute("aria-busy");
    ordersCount.textContent = "";
    previousButton.disabled = true;
    nextButton.disabled = true;
    ordersError.textContent = error.message;
    ordersError.hidden = false;
  }
}

async function loadOrderDetails(orderId) {
  detailsPanel.hidden = false;
  detailsPanel.replaceChildren(loadingIndicator("Loading order details..."));

  try {
    const order = await requestJSON(`/orders/${orderId}`);
    const list = element("ul", "order-items");
    for (const item of order.items) {
      list.append(
        element(
          "li",
          "",
          `${item.product_name} (${item.sku}) × ${item.quantity} — ${formatPrice(item.line_total)}`,
        ),
      );
    }

    detailsPanel.replaceChildren(
      element("h3", "", `Order #${order.order_id}`),
      element("p", "", `Status: ${order.status.replaceAll("_", " ")}`),
      element("p", "", `Customer ID: ${order.customer_id}`),
      element("p", "", `Delivery fee: ${formatPrice(order.delivery_fee)}`),
      list,
    );
  } catch (error) {
    detailsPanel.replaceChildren(element("p", "message error", error.message));
  }
}

statusFilter.addEventListener("change", () => refreshOrders(0));
previousButton.addEventListener("click", () =>
  refreshOrders(Math.max(0, currentOffset - pageSize)),
);
nextButton.addEventListener("click", () => refreshOrders(currentOffset + pageSize));
refreshOrders(0);
