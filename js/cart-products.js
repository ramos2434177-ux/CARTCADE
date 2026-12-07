// CARTCADE - displays and updates the product items in the existing Cart page.
// This connects the product catalogue to the Cart member's existing layout.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    var cartItemsContainer = document.getElementById("cart-items");
    if (!cartItemsContainer) {
        return;
    }
    var emptyMessage = document.getElementById("empty-cart-message");
    var SHIPPING_FEE = 0; // Demo checkout has no shipping charge in this prototype.
    function getCart() {
        try {
            var cart = CartCade.getCart();
            return Array.isArray(cart) ? cart : [];
        }
        catch (error) {
            console.error("Unable to load Cartcade cart:", error);
            return [];
        }
    }
    function saveCart(cart) {
        CartCade.saveCart(cart);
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
    function formatMoney(amount) {
        return "₱" + Math.max(0, Number(amount) || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }
    function updateCartCount(cart) {
        var count = cart.reduce(function (total, item) {
            return total + Math.max(0, Number(item.qty) || 0);
        }, 0);
        document.querySelectorAll("#cart-count, .cart-count strong").forEach(function (element) {
            element.textContent = String(count);
        });
    }
    function updateSummary(cart) {
        var totalItems = 0;
        var subtotal = 0;
        cart.forEach(function (item) {
            var product = CartCadeGetProduct(item.productId);
            var quantity = Math.max(0, Number(item.qty) || 0);
            if (product && quantity > 0) {
                totalItems += quantity;
                subtotal += CartCadeGetEffectivePrice(product) * quantity;
            }
        });
        var appliedVoucher = getAppliedVoucher();
        var discountRate = appliedVoucher ? Math.min(100, Math.max(0, Number(appliedVoucher.discount) || 0)) : 0;
        var discount = Math.min(subtotal, subtotal * discountRate / 100);
        var total = Math.max(0, subtotal + SHIPPING_FEE - discount);
        document.getElementById("total-items").textContent = String(totalItems);
        document.getElementById("subtotal").textContent = formatMoney(subtotal);
        document.getElementById("shipping-fee").textContent = formatMoney(SHIPPING_FEE);
        document.getElementById("voucher-discount").textContent = formatMoney(discount);
        document.getElementById("total-amount").textContent = formatMoney(total);
    }
    function createCartItem(item, product) {
        var quantity = Math.max(1, Number(item.qty) || 1);
        var article = document.createElement("article");
        article.className = "cart-item";
        var image = document.createElement("img");
        image.src = product.image;
        image.alt = product.alt;
        image.loading = "lazy";
        image.onerror = function () {
            image.onerror = null;
            image.src = "assets/images/product-fallback.svg";
        };
        var details = document.createElement("div");
        details.className = "cart-item-details";
        var title = document.createElement("h3");
        title.textContent = product.name;
        var price = document.createElement("p");
        price.textContent = "Unit Price: " + formatMoney(CartCadeGetEffectivePrice(product));
        var quantityControls = document.createElement("div");
        quantityControls.className = "quantity-controls";
        var decrease = document.createElement("button");
        decrease.type = "button";
        decrease.textContent = "−";
        decrease.setAttribute("aria-label", "Decrease " + product.name + " quantity");
        decrease.addEventListener("click", function () {
            changeQuantity(product.id, -1);
        });
        var quantityText = document.createElement("span");
        quantityText.textContent = "Qty: " + quantity;
        var increase = document.createElement("button");
        increase.type = "button";
        increase.textContent = "+";
        increase.setAttribute("aria-label", "Increase " + product.name + " quantity");
        increase.disabled = quantity >= product.stock;
        increase.addEventListener("click", function () {
            changeQuantity(product.id, 1);
        });
        quantityControls.append(decrease, quantityText, increase);
        details.append(title, price, quantityControls);
        var itemActions = document.createElement("div");
        itemActions.className = "cart-item-actions";
        var lineTotal = document.createElement("strong");
        lineTotal.className = "cart-line-total";
        lineTotal.textContent = formatMoney(CartCadeGetEffectivePrice(product) * quantity);
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-button";
        remove.textContent = "Remove";
        remove.addEventListener("click", function () {
            removeItem(product.id);
        });
        itemActions.append(lineTotal, remove);
        article.append(image, details, itemActions);
        return article;
    }
    function showOrderSuccessNotice() {
        var notice = document.getElementById("order-success-message");
        if (!notice) {
            return;
        }
        try {
            var savedNotice = sessionStorage.getItem("cartcade_order_success_notice");
            if (!savedNotice) {
                return;
            }
            var orderNotice = JSON.parse(savedNotice);
            sessionStorage.removeItem("cartcade_order_success_notice");
            var heading = document.createElement("strong");
            heading.textContent = "Order placed successfully!";
            var details = document.createElement("span");
            details.textContent = " Your order " + String(orderNotice.orderNumber || "") +
                " has been recorded. Total: " + formatMoney(orderNotice.total) +
                ". Your cart has been updated.";
            notice.replaceChildren(heading, details);
            notice.hidden = false;
        }
        catch (error) {
            console.error("Unable to display the order confirmation:", error);
            sessionStorage.removeItem("cartcade_order_success_notice");
        }
    }
    function renderCart() {
        var cart = getCart();
        cartItemsContainer.replaceChildren();
        var validCart = cart.filter(function (item) {
            return CartCadeGetProduct(item.productId) && Number(item.qty) > 0;
        });
        if (validCart.length !== cart.length) {
            saveCart(validCart);
            cart = validCart;
        }
        if (cart.length === 0) {
            emptyMessage.style.display = "block";
        }
        else {
            emptyMessage.style.display = "none";
            cart.forEach(function (item) {
                var product = CartCadeGetProduct(item.productId);
                if (product) {
                    cartItemsContainer.appendChild(createCartItem(item, product));
                }
            });
        }
        updateCartCount(cart);
        updateSummary(cart);
        var checkoutLink = document.getElementById("checkout-btn");
        if (checkoutLink) {
            checkoutLink.classList.toggle("checkout-disabled", cart.length === 0);
            checkoutLink.setAttribute("aria-disabled", cart.length === 0 ? "true" : "false");
        }
    }
    function changeQuantity(productId, change) {
        var cart = getCart();
        var item = cart.find(function (entry) {
            return String(entry.productId) === String(productId);
        });
        var product = CartCadeGetProduct(productId);
        if (!item || !product) {
            return;
        }
        var nextQuantity = (Number(item.qty) || 0) + change;
        if (nextQuantity <= 0) {
            removeItem(productId);
            return;
        }
        if (nextQuantity > product.stock) {
            return;
        }
        item.qty = nextQuantity;
        saveCart(cart);
        renderCart();
    }
    function removeItem(productId) {
        var cart = getCart().filter(function (item) {
            return String(item.productId) !== String(productId);
        });
        saveCart(cart);
        renderCart();
    }
    showOrderSuccessNotice();
    renderCart();
})();
