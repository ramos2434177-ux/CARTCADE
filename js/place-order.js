// CARTCADE - checkout summary and simulated order placement.
// storage.js and products-data.js must load before this file.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    if (window.CartCadeCloudData && window.CartCadeCloudData.ready) {
        await window.CartCadeCloudData.ready;
    }
    var orderItemsContainer = document.getElementById("order-items");
    var orderForm = document.getElementById("place-order-form");
    if (!orderItemsContainer || !orderForm || !window.CartCade || typeof CartCadeGetProduct !== "function") {
        return;
    }
    var emptyMessage = document.getElementById("empty-order-message");
    var placeOrderButton = document.getElementById("place-order-btn");
    var virtualPaymentDetails = document.getElementById("virtual-payment-details");
    var virtualPaymentProvider = document.getElementById("virtual-payment-provider");
    var SHIPPING_FEE = 0;
    var isSubmitting = false;
    function formatMoney(amount) {
        var safeAmount = Math.max(0, Number(amount) || 0);
        return "₱" + safeAmount.toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }
    function getCart() {
        try {
            var cart = CartCade.getCart();
            return Array.isArray(cart) ? cart : [];
        }
        catch (error) {
            console.error("Unable to load the Cartcade cart for checkout:", error);
            return [];
        }
    }
    function getValidCartItems() {
        return getCart().map(function (item) {
            var product = CartCadeGetProduct(item.productId);
            var quantity = Math.floor(Number(item.qty) || 0);
            if (!product || quantity <= 0) {
                return null;
            }
            return { productId: item.productId, product: product, quantity: quantity };
        }).filter(Boolean);
    }
    function getAppliedVoucher() {
        var saved = CartCade.getAppliedVoucher();
        if (!saved || !saved.code) {
            return null;
        }
        var voucher = CartCade.getAvailableVoucher(saved.code);
        if (!voucher) {
            CartCade.saveAppliedVoucher(null);
            return null;
        }
        return voucher;
    }
    function getTotals(items, appliedVoucher) {
        var totalItems = 0;
        var subtotal = 0;
        items.forEach(function (item) {
            totalItems += item.quantity;
            subtotal += CartCadeGetEffectivePrice(item.product) * item.quantity;
        });
        var discountRate = appliedVoucher
            ? Math.min(100, Math.max(0, Number(appliedVoucher.discount) || 0))
            : 0;
        var discount = Math.min(subtotal, subtotal * discountRate / 100);
        var total = Math.max(0, subtotal + SHIPPING_FEE - discount);
        return {
            totalItems: totalItems,
            subtotal: Number(subtotal.toFixed(2)),
            shipping: SHIPPING_FEE,
            discount: Number(discount.toFixed(2)),
            total: Number(total.toFixed(2)),
            discountRate: discountRate
        };
    }
    function createOrderItem(item) {
        var product = item.product;
        var orderItem = document.createElement("div");
        orderItem.className = "order-item";
        var imageContainer = document.createElement("div");
        imageContainer.className = "product-image";
        var image = document.createElement("img");
        image.src = product.image;
        image.alt = product.alt || product.name;
        image.loading = "lazy";
        image.onerror = function () {
            image.onerror = null;
            image.src = "assets/images/product-fallback.svg";
        };
        imageContainer.appendChild(image);
        var details = document.createElement("div");
        details.className = "product-details";
        var name = document.createElement("h3");
        name.textContent = product.name;
        var quantityText = document.createElement("p");
        quantityText.textContent = formatMoney(CartCadeGetEffectivePrice(product)) + " × " + item.quantity;
        details.append(name, quantityText);
        var lineTotal = document.createElement("strong");
        lineTotal.className = "product-price";
        lineTotal.textContent = formatMoney(CartCadeGetEffectivePrice(product) * item.quantity);
        orderItem.append(imageContainer, details, lineTotal);
        return orderItem;
    }
    function setText(elementId, value) {
        var element = document.getElementById(elementId);
        if (element) {
            element.textContent = value;
        }
    }
    function getPaymentChoice() {
        var selected = orderForm.querySelector('input[name="payment-method"]:checked');
        var method = selected ? selected.value : "cod";
        if (method === "virtual-payment") {
            return {
                type: "virtual-payment",
                method: "Virtual Payment - " + (virtualPaymentProvider ? virtualPaymentProvider.value : "GCash"),
                provider: virtualPaymentProvider ? virtualPaymentProvider.value : "GCash"
            };
        }
        return { type: "cod", method: "Cash on Delivery", provider: null };
    }
    function updatePaymentChoice() {
        var choice = getPaymentChoice();
        var isVirtual = choice.type === "virtual-payment";
        if (virtualPaymentDetails) {
            virtualPaymentDetails.hidden = !isVirtual;
        }
        if (virtualPaymentProvider) {
            virtualPaymentProvider.required = isVirtual;
        }
        if (placeOrderButton && !isSubmitting) {
            placeOrderButton.textContent = isVirtual ? "Simulate Payment & Place Order" : "Place Order";
        }
    }
    function renderOrderSummary() {
        var items = getValidCartItems();
        var appliedVoucher = getAppliedVoucher();
        var totals = getTotals(items, appliedVoucher);
        orderItemsContainer.replaceChildren();
        items.forEach(function (item) {
            orderItemsContainer.appendChild(createOrderItem(item));
        });
        setText("order-total-items", String(totals.totalItems));
        setText("order-subtotal", formatMoney(totals.subtotal));
        setText("order-shipping", formatMoney(totals.shipping));
        setText("order-discount", "-" + formatMoney(totals.discount));
        setText("order-total", formatMoney(totals.total));
        if (emptyMessage) {
            emptyMessage.style.display = items.length === 0 ? "block" : "none";
        }
        if (placeOrderButton) {
            placeOrderButton.disabled = items.length === 0 || isSubmitting;
            placeOrderButton.setAttribute("aria-disabled", items.length === 0 || isSubmitting ? "true" : "false");
        }
        var cartCount = document.getElementById("cart-count");
        if (cartCount) {
            cartCount.textContent = String(totals.totalItems);
        }
        return { items: items, appliedVoucher: appliedVoucher, totals: totals };
    }
    function getFormValue(id) {
        var field = document.getElementById(id);
        return field ? field.value.trim() : "";
    }
    function consumeAppliedVoucher(appliedVoucher, orderNumber) {
        if (!appliedVoucher) {
            return CartCade.saveAppliedVoucher(null);
        }
        return CartCade.useVoucher(appliedVoucher.code, orderNumber);
    }
    function makeOrder(snapshot, paymentChoice, paymentStatus, paymentReference, now) {
        var user = CartCade.getCurrentUser();
        var timestamp = Date.now();
        var orderNumber = "CC-" + timestamp;
        var items = snapshot.items.map(function (item) {
            return {
                productId: item.productId,
                name: item.product.name,
                price: Number(CartCadeGetEffectivePrice(item.product)),
                quantity: item.quantity,
                lineTotal: Number((CartCadeGetEffectivePrice(item.product) * item.quantity).toFixed(2)),
                image: item.product.image
            };
        });
        return {
            id: timestamp,
            orderNumber: orderNumber,
            trackingCode: "CC-TRK-" + String(timestamp).slice(-8),
            userId: user ? user.id : null,
            items: items,
            subtotal: snapshot.totals.subtotal,
            shipping: snapshot.totals.shipping,
            discount: snapshot.totals.discount,
            voucherCode: snapshot.appliedVoucher ? snapshot.appliedVoucher.code : null,
            total: snapshot.totals.total,
            customer: {
                fullName: getFormValue("customer-name"),
                contactNumber: getFormValue("contact-number"),
                email: getFormValue("email"),
                address: getFormValue("address"),
                deliveryNotes: getFormValue("delivery-notes")
            },
            paymentMethod: paymentChoice.method,
            paymentType: paymentChoice.type,
            paymentProvider: paymentChoice.provider,
            paymentStatus: paymentStatus,
            paymentReference: paymentReference,
            paymentSimulation: paymentChoice.type === "virtual-payment",
            paymentHistory: [{
                    status: paymentStatus,
                    date: now,
                    note: paymentChoice.type === "virtual-payment" ? "Virtual payment successfully simulated. No real money was charged." : "Cash on Delivery selected. Payment is due upon delivery."
                }],
            deliveryStatus: "Processing",
            statusHistory: [{ status: "Processing", date: now, note: "Order received and queued for processing." }],
            stockDeductedAt: now,
            status: "Processing",
            date: now,
            createdAt: now
        };
    }
    function resetSubmitButton() {
        isSubmitting = false;
        if (placeOrderButton) {
            placeOrderButton.disabled = false;
            placeOrderButton.textContent = "Place Order";
        }
    }
    async function handlePlaceOrder(event) {
        event.preventDefault();
        if (isSubmitting) {
            return;
        }
        var snapshot = renderOrderSummary();
        if (snapshot.items.length === 0) {
            window.alert("Your cart is empty. Please add products before placing your order.");
            return;
        }
        var latestProducts = CartCade.getProducts();
        var stockProblem = snapshot.items.find(function (item) {
            var latestProduct = latestProducts.find(function (product) {
                return String(product.id) === String(item.productId);
            });
            return !latestProduct || item.quantity > Math.max(0, Number(latestProduct.stock) || 0);
        });
        if (stockProblem) {
            window.alert("There is not enough stock for " + stockProblem.product.name + ". Please update your cart and try again.");
            return;
        }
        var paymentChoice = getPaymentChoice();
        var paymentStatus = "Pending";
        var paymentReference = null;
        if (paymentChoice.type === "virtual-payment") {
            var approved = window.confirm("SIMULATED " + paymentChoice.provider.toUpperCase() + " PAYMENT\n\n" +
                "Order total: " + formatMoney(snapshot.totals.total) + "\n\n" +
                "Continue with a simulated successful payment? No real money will be charged.");
            if (!approved) {
                return;
            }
            paymentStatus = "Paid";
            paymentReference = "SIM-" + Date.now();
        }
        isSubmitting = true;
        if (placeOrderButton) {
            placeOrderButton.disabled = true;
            placeOrderButton.textContent = "Placing Order...";
        }
        var previousProducts = latestProducts.map(function (product) { return Object.assign({}, product); });
        var previousCart = CartCade.getCart();
        var previousOrders = CartCade.getOrders();
        var previousVouchers = CartCade.getVouchers();
        var previousAppliedVoucher = CartCade.getAppliedVoucher();
        try {
            var now = new Date().toISOString();
            var order = makeOrder(snapshot, paymentChoice, paymentStatus, paymentReference, now);

            // Signed-in checkout is completed by a Supabase transaction that rechecks
            // prices, vouchers, and stock before saving the order.
            if (order.userId && window.CartCadeCloudData && CartCadeCloudData.isSignedIn()) {
                order = await CartCadeCloudData.placeOrder(order);
                if (!CartCade.saveCart([])) {
                    console.warn("The order was saved, but the local cart cache could not be cleared.");
                }
                if (window.CartCadeCloudCart && typeof CartCadeCloudCart.sync === "function") {
                    await CartCadeCloudCart.sync([]);
                }
                if (typeof CartCade.recordAction === "function") {
                    CartCade.recordAction("purchase", { orderNumber: order.orderNumber });
                    if (window.CartCadeCloudData && typeof CartCadeCloudData.saveProgress === "function") {
                        await CartCadeCloudData.saveProgress(CartCade.getProgress());
                    }
                }
                sessionStorage.setItem("cartcade_last_order_number", order.orderNumber);
                sessionStorage.setItem("cartcade_order_success_notice", JSON.stringify({
                    orderNumber: order.orderNumber,
                    total: order.total
                }));
                window.location.href = "order-confirmation.html?order=" + encodeURIComponent(order.orderNumber);
                return;
            }

            var updatedProducts = latestProducts.map(function (product) {
                var purchasedItem = snapshot.items.find(function (item) {
                    return String(item.productId) === String(product.id);
                });
                if (!purchasedItem) {
                    return product;
                }
                return Object.assign({}, product, {
                    stock: Math.max(0, Number(product.stock || 0) - purchasedItem.quantity)
                });
            });
            if (!CartCade.saveProducts(updatedProducts)) {
                throw new Error("Unable to update product stock.");
            }
            var orders = Array.isArray(previousOrders) ? previousOrders.slice() : [];
            orders.unshift(order);
            if (!CartCade.saveOrders(orders)) {
                throw new Error("Unable to save the order record.");
            }
            if (!consumeAppliedVoucher(snapshot.appliedVoucher, order.orderNumber)) {
                throw new Error("The selected voucher is no longer available.");
            }
            if (!CartCade.saveCart([])) {
                throw new Error("Unable to clear the shopping cart.");
            }
            if (typeof CartCade.recordAction === "function")
                CartCade.recordAction("purchase", { orderNumber: order.orderNumber });
            sessionStorage.setItem("cartcade_last_order_number", order.orderNumber);
            sessionStorage.setItem("cartcade_order_success_notice", JSON.stringify({
                orderNumber: order.orderNumber,
                total: order.total
            }));
            window.location.href = "order-confirmation.html?order=" + encodeURIComponent(order.orderNumber);
        }
        catch (error) {
            console.error("Unable to place the Cartcade order:", error);
            CartCade.saveProducts(previousProducts);
            CartCade.saveOrders(Array.isArray(previousOrders) ? previousOrders : []);
            CartCade.saveVouchers(Array.isArray(previousVouchers) ? previousVouchers : []);
            CartCade.saveAppliedVoucher(previousAppliedVoucher);
            CartCade.saveCart(Array.isArray(previousCart) ? previousCart : []);
            resetSubmitButton();
            window.alert(error && error.message ? "We could not place your order: " + error.message : "We could not place your order. Please try again.");
        }
    }
    orderForm.querySelectorAll('input[name="payment-method"]').forEach(function (radio) {
        radio.addEventListener("change", updatePaymentChoice);
    });
    orderForm.addEventListener("submit", handlePlaceOrder);
    updatePaymentChoice();
    renderOrderSummary();
})();
