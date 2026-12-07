// CARTCADE - customer order confirmation and simulated delivery tracking.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    if (window.CartCadeCloudData && window.CartCadeCloudData.ready) {
        await window.CartCadeCloudData.ready;
    }
    if (!window.CartCade) {
        return;
    }
    var lookupPanel = document.getElementById("order-not-found");
    var confirmationContent = document.getElementById("order-confirmation-content");
    var lookupForm = document.getElementById("order-lookup-form");
    var inlineLookupForm = document.getElementById("inline-order-lookup-form");
    var moneyFormatter = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    var deliverySteps = ["Processing", "Packed", "Shipped", "Out for Delivery", "Delivered"];
    function formatMoney(value) {
        return "₱" + moneyFormatter.format(Math.max(0, Number(value) || 0));
    }
    function formatDate(value) {
        if (!value)
            return "Awaiting update";
        var date = new Date(value);
        if (Number.isNaN(date.getTime()))
            return "Awaiting update";
        return date.toLocaleString("en-PH", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    }
    function setText(id, value) {
        var element = document.getElementById(id);
        if (element)
            element.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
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
    function findOrder(orderNumber) {
        return getOrders().find(function (order) {
            return String(order.orderNumber || "") === String(orderNumber || "");
        }) || null;
    }
    function getDeliveryStatus(order) {
        var accepted = ["Processing", "Packed", "Shipped", "Out for Delivery", "Delivered", "Cancelled"];
        if (accepted.indexOf(order.deliveryStatus) !== -1)
            return order.deliveryStatus;
        if (accepted.indexOf(order.status) !== -1)
            return order.status;
        return "Processing";
    }
    function createTimeline(order) {
        var timeline = document.getElementById("delivery-timeline");
        var currentStatus = getDeliveryStatus(order);
        var statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
        timeline.replaceChildren();
        if (currentStatus === "Cancelled") {
            var cancelledAt = statusHistory.slice().reverse().find(function (entry) { return entry.status === "Cancelled"; });
            var cancelledItem = document.createElement("li");
            cancelledItem.className = "timeline-item cancelled active";
            var marker = document.createElement("span");
            marker.className = "timeline-marker";
            var content = document.createElement("div");
            content.className = "timeline-content";
            var title = document.createElement("strong");
            title.textContent = "Order Cancelled";
            var date = document.createElement("span");
            date.textContent = formatDate(cancelledAt ? cancelledAt.date : order.updatedAt);
            content.append(title, date);
            cancelledItem.append(marker, content);
            timeline.appendChild(cancelledItem);
            document.getElementById("cancelled-order-notice").hidden = false;
            return;
        }
        document.getElementById("cancelled-order-notice").hidden = true;
        var currentIndex = Math.max(0, deliverySteps.indexOf(currentStatus));
        deliverySteps.forEach(function (step, index) {
            var latestEntry = statusHistory.slice().reverse().find(function (entry) { return entry.status === step; });
            var item = document.createElement("li");
            item.className = "timeline-item" + (index < currentIndex ? " complete" : "") + (index === currentIndex ? " active" : "");
            var marker = document.createElement("span");
            marker.className = "timeline-marker";
            var content = document.createElement("div");
            content.className = "timeline-content";
            var title = document.createElement("strong");
            title.textContent = step;
            var date = document.createElement("span");
            date.textContent = latestEntry ? formatDate(latestEntry.date) : (index === 0 ? formatDate(order.date || order.createdAt) : "Awaiting update");
            content.append(title, date);
            item.append(marker, content);
            timeline.appendChild(item);
        });
    }
    function renderItems(order) {
        var container = document.getElementById("confirmed-order-items");
        container.replaceChildren();
        (Array.isArray(order.items) ? order.items : []).forEach(function (item) {
            var row = document.createElement("div");
            row.className = "confirmed-item-row";
            var info = document.createElement("div");
            info.className = "confirmed-item-info";
            var name = document.createElement("strong");
            name.textContent = item.name || "Product";
            var quantity = document.createElement("span");
            quantity.textContent = "Qty: " + Math.max(0, Number(item.quantity) || 0);
            info.append(name, quantity);
            var total = document.createElement("strong");
            var lineTotal = Number(item.lineTotal);
            if (!Number.isFinite(lineTotal))
                lineTotal = (Number(item.price) || 0) * (Number(item.quantity) || 0);
            total.textContent = formatMoney(lineTotal);
            row.append(info, total);
            container.appendChild(row);
        });
    }
    function renderPaymentHistory(order) {
        var container = document.getElementById("payment-history-list");
        container.replaceChildren();
        var history = Array.isArray(order.paymentHistory) ? order.paymentHistory : [];
        if (!history.length) {
            history = [{ status: order.paymentStatus || "Pending", date: order.updatedAt || order.date, note: "Current simulated payment status." }];
        }
        history.forEach(function (entry) {
            var row = document.createElement("div");
            row.className = "payment-history-entry";
            var details = document.createElement("div");
            var status = document.createElement("strong");
            status.textContent = entry.status || "Pending";
            var note = document.createElement("span");
            note.textContent = entry.note || "Payment status updated.";
            details.append(status, note);
            var date = document.createElement("time");
            date.textContent = formatDate(entry.date);
            row.append(details, date);
            container.appendChild(row);
        });
        if (order.paymentReference) {
            var reference = document.createElement("p");
            reference.className = "payment-reference";
            reference.textContent = "Simulated Reference: " + order.paymentReference;
            container.appendChild(reference);
        }
    }
    function renderOrder(order) {
        if (!order) {
            confirmationContent.hidden = true;
            lookupPanel.hidden = false;
            return;
        }
        lookupPanel.hidden = true;
        confirmationContent.hidden = false;
        var deliveryStatus = getDeliveryStatus(order);
        var paymentStatus = order.paymentStatus || "Pending";
        setText("confirmed-order-number", order.orderNumber || "—");
        setText("confirmed-order-date", formatDate(order.date || order.createdAt));
        setText("confirmed-tracking-code", order.trackingCode || "Not assigned");
        setText("confirmed-payment-method", order.paymentMethod || "Not specified");
        setText("confirmed-payment-status", paymentStatus);
        var deliveryBadge = document.getElementById("confirmation-delivery-badge");
        deliveryBadge.textContent = deliveryStatus.toUpperCase();
        deliveryBadge.className = "status-badge status-" + deliveryStatus.toLowerCase().replace(/[^a-z]+/g, "-");
        var paymentNote = document.getElementById("payment-simulation-note");
        if (order.paymentType === "virtual-payment" || order.paymentSimulation) {
            paymentNote.textContent = paymentStatus === "Paid"
                ? "Virtual payment successfully simulated through " + (order.paymentProvider || "your selected channel") + ". No real money was charged."
                : "Your virtual payment is simulated only. The admin can update its payment status in the dashboard.";
        }
        else {
            paymentNote.textContent = "Cash on Delivery selected. Payment is due when the order is delivered. The admin can update the payment status.";
        }
        renderItems(order);
        setText("confirmed-subtotal", formatMoney(order.subtotal));
        setText("confirmed-shipping", formatMoney(order.shipping));
        setText("confirmed-discount", "-" + formatMoney(order.discount));
        setText("confirmed-total", formatMoney(order.total));
        setText("confirmed-discount-label", order.voucherCode ? "Voucher (" + order.voucherCode + ")" : "Voucher Discount");
        var customer = order.customer || {};
        setText("confirmed-customer-name", customer.fullName || customer.name || "Customer");
        setText("confirmed-customer-contact", customer.contactNumber || "");
        setText("confirmed-customer-address", customer.address || "");
        createTimeline(order);
        renderPaymentHistory(order);
    }
    function lookupByNumberAndEmail(orderNumber, email) {
        var normalizedNumber = String(orderNumber || "").trim().toUpperCase();
        var normalizedEmail = String(email || "").trim().toLowerCase();
        return getOrders().find(function (order) {
            var customerEmail = String((order.customer || {}).email || "").trim().toLowerCase();
            return String(order.orderNumber || "").toUpperCase() === normalizedNumber && customerEmail === normalizedEmail;
        }) || null;
    }
    function handleLookup(event, numberId, emailId, errorId) {
        event.preventDefault();
        var order = lookupByNumberAndEmail(document.getElementById(numberId).value, document.getElementById(emailId).value);
        if (!order) {
            if (errorId) {
                var error = document.getElementById(errorId);
                error.textContent = "We couldn't find an order with those details in this browser.";
                error.hidden = false;
            }
            return;
        }
        if (errorId)
            document.getElementById(errorId).hidden = true;
        window.history.replaceState({}, "", "order-confirmation.html?order=" + encodeURIComponent(order.orderNumber));
        renderOrder(order);
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (lookupForm) {
        lookupForm.addEventListener("submit", function (event) {
            handleLookup(event, "lookup-order-number", "lookup-email", "lookup-error");
        });
    }
    if (inlineLookupForm) {
        inlineLookupForm.addEventListener("submit", function (event) {
            handleLookup(event, "inline-lookup-order-number", "inline-lookup-email", "inline-lookup-error");
        });
    }
    var queryOrder = new URLSearchParams(window.location.search).get("order") || sessionStorage.getItem("cartcade_last_order_number");
    renderOrder(queryOrder ? findOrder(queryOrder) : null);
})();
