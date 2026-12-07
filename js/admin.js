// CARTCADE - Admin Dashboard with Supabase role verification.
// Products and authenticated orders are shared through Supabase.
(async function () {
    "use strict";
    if (window.CartCadeSupabaseAuth) {
        await window.CartCadeSupabaseAuth.ready;
    }
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    if (window.CartCadeCloudData && window.CartCadeCloudData.ready) {
        await window.CartCadeCloudData.ready;
    }
    if (!window.CartCade) {
        return;
    }
    var loginScreen = document.getElementById("admin-login-screen");
    var dashboard = document.getElementById("admin-dashboard");
    var loginMessage = document.getElementById("admin-login-message");
    var logoutButton = document.getElementById("admin-logout");
    var productModal = document.getElementById("product-modal");
    var orderModal = document.getElementById("order-modal");
    var productForm = document.getElementById("product-form");
    var orderStatusForm = document.getElementById("order-status-form");
    var toast = document.getElementById("admin-toast");
    var toastTimer = null;
    function formatMoney(amount) {
        return "₱" + Math.max(0, Number(amount) || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }
    function getProducts() {
        var products = CartCade.getProducts();
        return Array.isArray(products) ? products : [];
    }
    function getOrders() {
        try {
            var orders = CartCade.getOrders();
            return Array.isArray(orders) ? orders : [];
        }
        catch (error) {
            console.error("Unable to load Cartcade orders:", error);
            return [];
        }
    }
    function saveOrders(orders) {
        try {
            return CartCade.saveOrders(orders) !== false;
        }
        catch (error) {
            console.error("Unable to save Cartcade orders:", error);
            showToast("The order update could not be saved.");
            return false;
        }
    }
    function showToast(message) {
        if (!toast) {
            return;
        }
        toast.textContent = message;
        toast.classList.add("show");
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            toast.classList.remove("show");
        }, 2600);
    }
    function showLogin() {
        loginScreen.hidden = false;
        dashboard.hidden = true;
        logoutButton.hidden = true;
    }
    function showDashboard() {
        loginScreen.hidden = true;
        dashboard.hidden = false;
        logoutButton.hidden = false;
        renderDashboard();
    }
    async function isAdminSignedIn() {
        var user = CartCade.getCurrentUser();
        if (!user || !window.cartcadeSupabase) {
            return false;
        }
        var result = await window.cartcadeSupabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();
        return !result.error && result.data && result.data.role === "admin";
    }
    logoutButton.addEventListener("click", async function () {
        await CartCade.logout();
        window.location.href = "login.html";
    });
    function formatDate(value) {
        if (!value) {
            return "—";
        }
        var date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return "—";
        }
        return date.toLocaleString("en-PH", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
    }
    function getPaymentStatus(order) {
        return order.paymentStatus || "Pending";
    }
    function getDeliveryStatus(order) {
        var acceptedStatuses = ["Processing", "Packed", "Shipped", "Out for Delivery", "Delivered", "Cancelled"];
        if (acceptedStatuses.indexOf(order.deliveryStatus) !== -1) {
            return order.deliveryStatus;
        }
        if (acceptedStatuses.indexOf(order.status) !== -1) {
            return order.status;
        }
        return "Processing";
    }
    function getCustomerName(order) {
        var customer = order.customer || {};
        if (customer.fullName) {
            return customer.fullName;
        }
        if (customer.name) {
            return customer.name;
        }
        if (order.userId !== null && order.userId !== undefined) {
            var users = CartCade.getUsers();
            var user = users.find(function (entry) {
                return String(entry.id) === String(order.userId);
            });
            if (user) {
                return user.username || user.email;
            }
        }
        return "Guest Customer";
    }
    function statusClass(status) {
        return "admin-status-" + String(status || "pending").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    }
    function createStatusPill(status) {
        var pill = document.createElement("span");
        pill.className = "admin-status-pill " + statusClass(status);
        pill.textContent = status;
        return pill;
    }
    function sortOrdersNewestFirst(orders) {
        return orders.slice().sort(function (a, b) {
            var aDate = new Date(a.date || a.createdAt || 0).getTime() || Number(a.id) || 0;
            var bDate = new Date(b.date || b.createdAt || 0).getTime() || Number(b.id) || 0;
            return bDate - aDate;
        });
    }
    function renderStats() {
        var products = getProducts();
        var orders = getOrders();
        var paidSales = orders.reduce(function (total, order) {
            if (getPaymentStatus(order) === "Paid" && getDeliveryStatus(order) !== "Cancelled") {
                return total + (Number(order.total) || 0);
            }
            return total;
        }, 0);
        var lowStock = products.filter(function (product) {
            return Number(product.stock) <= 5;
        }).length;
        document.getElementById("stat-products").textContent = String(products.length);
        document.getElementById("stat-orders").textContent = String(orders.length);
        document.getElementById("stat-sales").textContent = formatMoney(paidSales);
        document.getElementById("stat-low-stock").textContent = String(lowStock);
    }
    function createTextCell(value) {
        var cell = document.createElement("td");
        cell.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
        return cell;
    }
    function createViewButton(order) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "admin-mini-button";
        button.textContent = "VIEW";
        button.dataset.openOrder = String(order.id || order.orderNumber || "");
        return button;
    }
    function renderRecentOrders() {
        var body = document.getElementById("recent-orders-body");
        var empty = document.getElementById("recent-orders-empty");
        var recent = sortOrdersNewestFirst(getOrders()).slice(0, 5);
        body.replaceChildren();
        recent.forEach(function (order) {
            var row = document.createElement("tr");
            row.appendChild(createTextCell(order.orderNumber || ("CC-" + order.id)));
            row.appendChild(createTextCell(getCustomerName(order)));
            row.appendChild(createTextCell(formatDate(order.date || order.createdAt)));
            row.appendChild(createTextCell(formatMoney(order.total)));
            var paymentCell = document.createElement("td");
            paymentCell.appendChild(createStatusPill(getPaymentStatus(order)));
            row.appendChild(paymentCell);
            var actionCell = document.createElement("td");
            actionCell.appendChild(createViewButton(order));
            row.appendChild(actionCell);
            body.appendChild(row);
        });
        empty.hidden = recent.length > 0;
    }
    function renderProducts() {
        var body = document.getElementById("products-table-body");
        var search = document.getElementById("product-search").value.trim().toLowerCase();
        var products = getProducts().filter(function (product) {
            return [product.name, product.category, product.badge, product.id].join(" ").toLowerCase().includes(search);
        });
        body.replaceChildren();
        document.getElementById("product-total-label").textContent = getProducts().length + (getProducts().length === 1 ? " product" : " products");
        products.forEach(function (product) {
            var row = document.createElement("tr");
            var productCell = document.createElement("td");
            var productWrap = document.createElement("div");
            productWrap.className = "admin-product-cell";
            var image = document.createElement("img");
            image.className = "admin-product-thumb";
            image.src = product.image || "assets/images/product-fallback.svg";
            image.alt = product.alt || product.name || "Product image";
            image.onerror = function () {
                image.onerror = null;
                image.src = "assets/images/product-fallback.svg";
            };
            var nameWrap = document.createElement("div");
            var name = document.createElement("span");
            name.className = "admin-product-name";
            name.textContent = product.name || "Unnamed Product";
            var id = document.createElement("small");
            id.className = "admin-product-id";
            id.textContent = "ID: " + product.id;
            nameWrap.append(name, id);
            productWrap.append(image, nameWrap);
            productCell.appendChild(productWrap);
            row.appendChild(productCell);
            row.appendChild(createTextCell(product.category));
            row.appendChild(createTextCell(formatMoney(product.price)));
            var stockCell = document.createElement("td");
            var stock = document.createElement("span");
            stock.className = "admin-stock " + (Number(product.stock) <= 5 ? "admin-stock-low" : "admin-stock-good");
            stock.textContent = String(Math.max(0, Number(product.stock) || 0));
            stockCell.appendChild(stock);
            row.appendChild(stockCell);
            var statusCell = document.createElement("td");
            statusCell.appendChild(createStatusPill(Number(product.stock) > 0 ? "In Stock" : "Out of Stock"));
            row.appendChild(statusCell);
            var actionsCell = document.createElement("td");
            var actions = document.createElement("div");
            actions.className = "admin-action-buttons";
            var editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "admin-mini-button";
            editButton.textContent = "EDIT";
            editButton.dataset.editProduct = String(product.id);
            var deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "admin-mini-button danger";
            deleteButton.textContent = "DELETE";
            deleteButton.dataset.deleteProduct = String(product.id);
            actions.append(editButton, deleteButton);
            actionsCell.appendChild(actions);
            row.appendChild(actionsCell);
            body.appendChild(row);
        });
        document.getElementById("products-empty").hidden = products.length > 0;
    }
    function renderOrders() {
        var body = document.getElementById("orders-table-body");
        var search = document.getElementById("order-search").value.trim().toLowerCase();
        var orders = sortOrdersNewestFirst(getOrders()).filter(function (order) {
            var customer = order.customer || {};
            var searchable = [
                order.orderNumber,
                getCustomerName(order),
                customer.email,
                customer.contactNumber,
                customer.address
            ].join(" ").toLowerCase();
            return searchable.includes(search);
        });
        body.replaceChildren();
        document.getElementById("order-total-label").textContent = getOrders().length + (getOrders().length === 1 ? " order" : " orders");
        orders.forEach(function (order) {
            var row = document.createElement("tr");
            row.appendChild(createTextCell(order.orderNumber || ("CC-" + order.id)));
            row.appendChild(createTextCell(getCustomerName(order)));
            row.appendChild(createTextCell(formatDate(order.date || order.createdAt)));
            row.appendChild(createTextCell(formatMoney(order.total)));
            var paymentCell = document.createElement("td");
            paymentCell.appendChild(createStatusPill(getPaymentStatus(order)));
            row.appendChild(paymentCell);
            var deliveryCell = document.createElement("td");
            deliveryCell.appendChild(createStatusPill(getDeliveryStatus(order)));
            row.appendChild(deliveryCell);
            var actionCell = document.createElement("td");
            actionCell.appendChild(createViewButton(order));
            row.appendChild(actionCell);
            body.appendChild(row);
        });
        document.getElementById("orders-empty").hidden = orders.length > 0;
    }
    function renderAnalytics() {
        var orders = getOrders();
        var products = getProducts();
        var sales = {};
        orders.forEach(function (order) {
            if (getDeliveryStatus(order) === "Cancelled")
                return;
            (order.items || []).forEach(function (item) {
                var key = String(item.productId || item.name);
                if (!sales[key])
                    sales[key] = { name: item.name || key, quantity: 0 };
                sales[key].quantity += Math.max(0, Number(item.quantity) || 0);
            });
        });
        var best = Object.keys(sales).map(function (key) { return sales[key]; }).sort(function (a, b) { return b.quantity - a.quantity; }).slice(0, 5);
        var bestBox = document.getElementById("admin-best-sellers");
        bestBox.replaceChildren();
        best.forEach(function (item) { var row = document.createElement("p"); row.textContent = item.name + " · " + item.quantity + " sold"; bestBox.appendChild(row); });
        if (!best.length)
            bestBox.textContent = "No sales have been recorded yet.";
        var low = products.filter(function (product) { return Number(product.stock) <= 5; }).sort(function (a, b) { return Number(a.stock) - Number(b.stock); });
        var lowBox = document.getElementById("admin-low-stock-list");
        lowBox.replaceChildren();
        low.slice(0, 6).forEach(function (item) { var row = document.createElement("p"); row.textContent = item.name + " · " + Math.max(0, Number(item.stock) || 0) + " left"; lowBox.appendChild(row); });
        if (!low.length)
            lowBox.textContent = "All products have more than 5 items in stock.";
        var customers = CartCade.getUsers();
        var customerIds = {};
        orders.forEach(function (order) { if (order.userId !== null && order.userId !== undefined)
            customerIds[String(order.userId)] = true; });
        var customerBox = document.getElementById("admin-customer-overview");
        customerBox.replaceChildren();
        ["Registered accounts: " + customers.length, "Customers with orders: " + Object.keys(customerIds).length, "Guest orders: " + orders.filter(function (order) { return order.userId === null || order.userId === undefined; }).length].forEach(function (value) { var row = document.createElement("p"); row.textContent = value; customerBox.appendChild(row); });
        var activityBox = document.getElementById("admin-activity-log");
        activityBox.replaceChildren();
        sortOrdersNewestFirst(orders).slice(0, 5).forEach(function (order) { var latest = (order.statusHistory || []).slice(-1)[0]; var row = document.createElement("p"); row.textContent = (order.orderNumber || "Order") + " · " + (latest ? latest.status : getDeliveryStatus(order)) + " · " + formatDate(latest ? latest.date : order.date); activityBox.appendChild(row); });
        if (!orders.length)
            activityBox.textContent = "Store activity will appear after orders are placed.";
        var statusBox = document.getElementById("admin-order-status-summary");
        statusBox.replaceChildren();
        ["Processing", "Packed", "Shipped", "Out for Delivery", "Delivered", "Cancelled"].forEach(function (status) {
            var count = orders.filter(function (order) { return getDeliveryStatus(order) === status; }).length;
            var row = document.createElement("p");
            row.textContent = status + " · " + count;
            statusBox.appendChild(row);
        });
        var now = new Date();
        var monthSales = orders.reduce(function (total, order) {
            var date = new Date(order.date || order.createdAt || 0);
            if (getPaymentStatus(order) === "Paid" && getDeliveryStatus(order) !== "Cancelled" && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth())
                return total + (Number(order.total) || 0);
            return total;
        }, 0);
        var monthBox = document.getElementById("admin-month-sales");
        monthBox.textContent = formatMoney(monthSales) + " in paid, non-cancelled orders this month.";
    }
    function renderDashboard() {
        renderStats();
        renderAnalytics();
        renderRecentOrders();
        renderProducts();
        renderOrders();
    }
    function openProductModal(product) {
        productForm.reset();
        document.getElementById("product-form-message").hidden = true;
        document.getElementById("product-modal-title").textContent = product ? "Edit Product" : "Add Product";
        document.getElementById("product-id").value = product ? String(product.id) : "";
        document.getElementById("product-name").value = product ? product.name || "" : "";
        document.getElementById("product-category").value = product ? product.category || "" : "";
        document.getElementById("product-badge").value = product ? product.badge || "" : "";
        document.getElementById("product-price").value = product ? Number(product.price) || 0 : "";
        document.getElementById("product-stock").value = product ? Math.max(0, Number(product.stock) || 0) : 0;
        document.getElementById("product-description").value = product ? product.description || "" : "";
        document.getElementById("product-image").value = product ? product.image || "" : "assets/images/product-fallback.svg";
        document.getElementById("product-alt").value = product ? product.alt || "" : "";
        document.getElementById("product-features").value = product && Array.isArray(product.features) ? product.features.join("\n") : "";
        productModal.hidden = false;
        document.getElementById("product-name").focus();
    }
    function closeProductModal() {
        productModal.hidden = true;
    }
    async function saveProduct(event) {
        event.preventDefault();
        var message = document.getElementById("product-form-message");
        var idValue = document.getElementById("product-id").value;
        var name = document.getElementById("product-name").value.trim();
        var category = document.getElementById("product-category").value.trim();
        var price = Number(document.getElementById("product-price").value);
        var stock = Number(document.getElementById("product-stock").value);
        var description = document.getElementById("product-description").value.trim();
        if (!name || !category || !description || !Number.isFinite(price) || price <= 0 || !Number.isInteger(stock) || stock < 0) {
            message.textContent = "Please enter a name, category, description, valid price, and whole-number stock amount.";
            message.hidden = false;
            return;
        }
        var products = getProducts().slice();
        var image = document.getElementById("product-image").value.trim() || "assets/images/product-fallback.svg";
        var existingProduct = products.find(function (item) {
            return idValue && String(item.id) === String(idValue);
        });
        var isNew = !existingProduct;
        var product = {
            id: existingProduct ? Number(existingProduct.id) : null,
            name: name,
            category: category,
            price: Number(price.toFixed(2)),
            salePrice: existingProduct ? existingProduct.salePrice : undefined,
            badge: document.getElementById("product-badge").value.trim() || "NEW ARRIVAL",
            stock: stock,
            image: image,
            alt: document.getElementById("product-alt").value.trim() || name,
            description: description,
            features: document.getElementById("product-features").value.split("\n").map(function (feature) {
                return feature.trim();
            }).filter(Boolean)
        };

        if (!window.CartCadeSupabaseProducts) {
            message.textContent = "The Supabase product connection is unavailable. Please reload the page and try again.";
            message.hidden = false;
            return;
        }

        var saveResult = await window.CartCadeSupabaseProducts.save(product, isNew);
        if (saveResult.error) {
            console.error("Unable to save the product to Supabase:", saveResult.error);
            message.textContent = "The product could not be saved to the shared catalog. " + (saveResult.error.message || "Please try again.");
            message.hidden = false;
            return;
        }

        closeProductModal();
        renderDashboard();
        showToast(isNew ? "Product added to the shared catalog." : "Product information updated in the shared catalog.");
    }
    async function deleteProduct(productId) {
        var products = getProducts();
        var product = products.find(function (item) { return String(item.id) === String(productId); });
        if (!product) {
            return;
        }
        var confirmed = window.confirm("Delete " + product.name + " from the store catalog? Existing order records will remain available.");
        if (!confirmed) {
            return;
        }
        if (!window.CartCadeSupabaseProducts) {
            showToast("The Supabase product connection is unavailable. Please reload and try again.");
            return;
        }
        var deleteResult = await window.CartCadeSupabaseProducts.deactivate(productId);
        if (deleteResult.error) {
            console.error("Unable to deactivate the product in Supabase:", deleteResult.error);
            showToast("The product could not be removed from the shared catalog.");
            return;
        }
        // The product is hidden from the public catalog, but its database row is retained
        // so existing order records and references are not broken.
        // Remove deleted items from the shared browser cart so checkout does not keep a broken item.
        try {
            var cart = CartCade.getCart();
            CartCade.saveCart(cart.filter(function (item) {
                return String(item.productId) !== String(productId);
            }));
        }
        catch (error) {
            console.error("Unable to clean up the cart after product deletion:", error);
        }
        renderDashboard();
        showToast("Product removed from the shared catalog.");
    }
    function appendInfoCard(parent, title, values) {
        var card = document.createElement("section");
        card.className = "admin-order-info-card";
        var heading = document.createElement("h3");
        heading.textContent = title;
        card.appendChild(heading);
        values.forEach(function (entry) {
            var line = document.createElement("p");
            var label = document.createElement("strong");
            label.textContent = entry[0] + ": ";
            line.append(label, document.createTextNode(entry[1] || "—"));
            card.appendChild(line);
        });
        parent.appendChild(card);
    }
    function appendOrderLine(parent, title, value) {
        var line = document.createElement("div");
        line.className = "admin-order-line";
        var label = document.createElement("span");
        label.textContent = title;
        var amount = document.createElement("strong");
        amount.textContent = value;
        line.append(label, amount);
        parent.appendChild(line);
    }
    function openOrderModal(order) {
        if (!order) {
            return;
        }
        var content = document.getElementById("order-modal-content");
        content.replaceChildren();
        document.getElementById("order-modal-title").textContent = order.orderNumber || ("CC-" + order.id);
        document.getElementById("status-order-id").value = String(order.id || order.orderNumber || "");
        var customer = order.customer || {};
        var customerGrid = document.createElement("div");
        customerGrid.className = "admin-order-customer-grid";
        appendInfoCard(customerGrid, "CUSTOMER DETAILS", [
            ["Name", getCustomerName(order)],
            ["Email", customer.email || ""],
            ["Contact", customer.contactNumber || ""],
            ["User ID", order.userId === null || order.userId === undefined ? "Guest checkout" : String(order.userId)]
        ]);
        appendInfoCard(customerGrid, "DELIVERY DETAILS", [
            ["Address", customer.address || ""],
            ["Notes", customer.deliveryNotes || ""],
            ["Order Date", formatDate(order.date || order.createdAt)],
            ["Tracking Code", order.trackingCode || "Not assigned"]
        ]);
        appendInfoCard(customerGrid, "PAYMENT DETAILS", [
            ["Payment Method", order.paymentMethod || "Not specified"],
            ["Payment Status", getPaymentStatus(order)],
            ["Payment Reference", order.paymentReference || "Not applicable"],
            ["Simulated Payment", order.paymentSimulation ? "Yes" : "No"]
        ]);
        content.appendChild(customerGrid);
        var itemPanel = document.createElement("section");
        itemPanel.className = "admin-order-items";
        var itemHeading = document.createElement("h3");
        itemHeading.textContent = "PURCHASED PRODUCTS";
        itemPanel.appendChild(itemHeading);
        (Array.isArray(order.items) ? order.items : []).forEach(function (item) {
            var quantity = Math.max(0, Number(item.quantity) || 0);
            var lineTotal = Number(item.lineTotal);
            if (!Number.isFinite(lineTotal)) {
                lineTotal = (Number(item.price) || 0) * quantity;
            }
            appendOrderLine(itemPanel, (item.name || "Product") + " × " + quantity, formatMoney(lineTotal));
        });
        if (!order.items || order.items.length === 0) {
            appendOrderLine(itemPanel, "No item details were saved", "—");
        }
        content.appendChild(itemPanel);
        var totals = document.createElement("div");
        totals.className = "admin-order-total-list";
        appendOrderLine(totals, "Subtotal", formatMoney(order.subtotal));
        appendOrderLine(totals, "Shipping", formatMoney(order.shipping));
        appendOrderLine(totals, "Voucher" + (order.voucherCode ? " (" + order.voucherCode + ")" : ""), "−" + formatMoney(order.discount));
        var grandTotal = document.createElement("p");
        grandTotal.className = "grand-total";
        var totalLabel = document.createElement("span");
        totalLabel.textContent = "ORDER TOTAL";
        var totalAmount = document.createElement("strong");
        totalAmount.textContent = formatMoney(order.total);
        grandTotal.append(totalLabel, totalAmount);
        totals.appendChild(grandTotal);
        content.appendChild(totals);
        if (order.orderNumber) {
            var trackingLink = document.createElement("a");
            trackingLink.className = "admin-mini-button";
            trackingLink.href = "order-confirmation.html?order=" + encodeURIComponent(order.orderNumber);
            trackingLink.target = "_blank";
            trackingLink.rel = "noopener";
            trackingLink.textContent = "VIEW CUSTOMER TRACKING PAGE";
            trackingLink.style.display = "inline-flex";
            trackingLink.style.alignItems = "center";
            trackingLink.style.marginTop = "14px";
            content.appendChild(trackingLink);
        }
        document.getElementById("order-payment-status").value = getPaymentStatus(order);
        document.getElementById("order-delivery-status").value = getDeliveryStatus(order);
        orderModal.hidden = false;
    }
    function closeOrderModal() {
        orderModal.hidden = true;
    }
    function updateOrderStatuses(event) {
        event.preventDefault();
        var orderId = document.getElementById("status-order-id").value;
        var orders = getOrders();
        var order = orders.find(function (item) {
            return String(item.id || item.orderNumber || "") === orderId;
        });
        if (!order) {
            showToast("This order could not be found.");
            closeOrderModal();
            return;
        }
        var previousDeliveryStatus = getDeliveryStatus(order);
        var nextDeliveryStatus = document.getElementById("order-delivery-status").value;
        var previousPaymentStatus = getPaymentStatus(order);
        var nextPaymentStatus = document.getElementById("order-payment-status").value;
        if (order.cloudOrder && window.CartCadeCloudData && CartCadeCloudData.isSignedIn()) {
            CartCadeCloudData.updateOrderStatus(order.id, nextPaymentStatus, nextDeliveryStatus).then(function () {
                closeOrderModal();
                renderDashboard();
                showToast(nextDeliveryStatus === "Cancelled" ? "Order cancelled and stock restored." : "Order payment and delivery statuses updated.");
            }).catch(function (error) {
                showToast(error && error.message ? error.message : "Unable to update this order.");
            });
            return;
        }
        var previousProducts = getProducts().map(function (product) { return Object.assign({}, product); });
        // Restock items once when an order is cancelled. If it is reopened,
        // reserve the same quantities again only when enough stock is available.
        if (previousDeliveryStatus !== "Cancelled" && nextDeliveryStatus === "Cancelled" && order.stockDeductedAt && !order.stockRestoredAt) {
            var restoredProducts = previousProducts.map(function (product) {
                var orderedItem = (order.items || []).find(function (item) {
                    return String(item.productId) === String(product.id);
                });
                if (!orderedItem) {
                    return product;
                }
                return Object.assign({}, product, {
                    stock: Math.max(0, Number(product.stock) || 0) + Math.max(0, Number(orderedItem.quantity) || 0)
                });
            });
            if (!CartCade.saveProducts(restoredProducts)) {
                showToast("The order could not be cancelled because stock could not be restored.");
                return;
            }
            order.stockRestoredAt = new Date().toISOString();
        }
        else if (previousDeliveryStatus === "Cancelled" && nextDeliveryStatus !== "Cancelled" && order.stockDeductedAt && order.stockRestoredAt) {
            var stockShortage = (order.items || []).find(function (orderedItem) {
                var currentProduct = previousProducts.find(function (product) {
                    return String(product.id) === String(orderedItem.productId);
                });
                return currentProduct && Math.max(0, Number(orderedItem.quantity) || 0) > Math.max(0, Number(currentProduct.stock) || 0);
            });
            if (stockShortage) {
                showToast("Not enough stock to reopen this order. Update inventory first.");
                return;
            }
            var reservedProducts = previousProducts.map(function (product) {
                var orderedItem = (order.items || []).find(function (item) {
                    return String(item.productId) === String(product.id);
                });
                if (!orderedItem) {
                    return product;
                }
                return Object.assign({}, product, {
                    stock: Math.max(0, Number(product.stock) || 0) - Math.max(0, Number(orderedItem.quantity) || 0)
                });
            });
            if (!CartCade.saveProducts(reservedProducts)) {
                showToast("The order could not be reopened because stock could not be reserved.");
                return;
            }
            delete order.stockRestoredAt;
        }
        var statusUpdatedAt = new Date().toISOString();
        if (!Array.isArray(order.paymentHistory)) {
            order.paymentHistory = [{
                    status: previousPaymentStatus,
                    date: order.date || order.createdAt || statusUpdatedAt,
                    note: "Previous recorded payment status."
                }];
        }
        if (previousPaymentStatus !== nextPaymentStatus) {
            order.paymentHistory.push({
                status: nextPaymentStatus,
                date: statusUpdatedAt,
                note: "Payment status updated by the admin."
            });
            if (nextPaymentStatus === "Paid") {
                order.paymentConfirmedAt = statusUpdatedAt;
            }
        }
        if (!Array.isArray(order.statusHistory)) {
            order.statusHistory = [{
                    status: previousDeliveryStatus,
                    date: order.date || order.createdAt || statusUpdatedAt,
                    note: "Previous recorded delivery status."
                }];
        }
        if (previousDeliveryStatus !== nextDeliveryStatus) {
            order.statusHistory.push({
                status: nextDeliveryStatus,
                date: statusUpdatedAt,
                note: nextDeliveryStatus === "Cancelled" ? "Order cancelled by the admin." : "Delivery status updated by the admin."
            });
        }
        order.paymentStatus = nextPaymentStatus;
        order.deliveryStatus = nextDeliveryStatus;
        // Keep the older status field in sync for pages or records that still read it.
        order.status = order.deliveryStatus;
        order.updatedAt = statusUpdatedAt;
        if (!saveOrders(orders)) {
            CartCade.saveProducts(previousProducts);
            return;
        }
        closeOrderModal();
        renderDashboard();
        showToast(nextDeliveryStatus === "Cancelled" ? "Order cancelled and stock restored." : "Order payment and delivery statuses updated.");
    }
    document.getElementById("add-product-button").addEventListener("click", function () {
        openProductModal(null);
    });
    document.getElementById("product-search").addEventListener("input", renderProducts);
    document.getElementById("order-search").addEventListener("input", renderOrders);
    productForm.addEventListener("submit", saveProduct);
    orderStatusForm.addEventListener("submit", updateOrderStatuses);
    document.addEventListener("click", function (event) {
        var editButton = event.target.closest("[data-edit-product]");
        if (editButton) {
            var editProduct = getProducts().find(function (item) {
                return String(item.id) === editButton.dataset.editProduct;
            });
            openProductModal(editProduct || null);
            return;
        }
        var deleteButton = event.target.closest("[data-delete-product]");
        if (deleteButton) {
            deleteProduct(deleteButton.dataset.deleteProduct);
            return;
        }
        var orderButton = event.target.closest("[data-open-order]");
        if (orderButton) {
            var selectedOrder = getOrders().find(function (item) {
                return String(item.id || item.orderNumber || "") === orderButton.dataset.openOrder;
            });
            openOrderModal(selectedOrder);
            return;
        }
        if (event.target.closest("[data-close-product-modal]")) {
            closeProductModal();
        }
        if (event.target.closest("[data-close-order-modal]")) {
            closeOrderModal();
        }
    });
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            closeProductModal();
            closeOrderModal();
        }
    });
    // Reflect updates made by the storefront in another browser tab.
    window.addEventListener("storage", function (event) {
        if (["cartcade_products", "cartcade_orders"].indexOf(event.key) !== -1 && !dashboard.hidden) {
            renderDashboard();
        }
    });
    window.addEventListener("focus", function () {
        if (!dashboard.hidden) {
            renderDashboard();
        }
    });
    if (await isAdminSignedIn()) {
        showDashboard();
    }
    else {
        showLogin();
        if (loginMessage) {
            loginMessage.textContent = CartCade.getCurrentUser()
                ? "This account does not have administrator access. Sign in with an authorized admin account."
                : "Please sign in with your Cartcade administrator account.";
            loginMessage.hidden = false;
        }
    }
})();
