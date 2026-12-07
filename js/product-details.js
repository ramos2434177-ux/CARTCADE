// CARTCADE - product details page based on the submitted member work.
// Adding products here uses the same CartCade cart as the Shop and Cart pages.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    var detailsContainer = document.getElementById("productDetails");
    if (!detailsContainer) {
        return;
    }
    var productId = new URLSearchParams(window.location.search).get("id");
    var selectedProduct = CartCadeGetProduct(productId);
    function updateCartCount() {
        var cart = CartCade.getCart();
        var count = cart.reduce(function (total, item) {
            return total + Math.max(0, Number(item.qty) || 0);
        }, 0);
        document.querySelectorAll("#cart-count, .cart-count strong").forEach(function (element) {
            element.textContent = String(count);
        });
    }
    function showNotFound() {
        var wrapper = document.createElement("div");
        wrapper.className = "details-not-found";
        var icon = document.createElement("span");
        icon.className = "search-icon";
        icon.setAttribute("aria-hidden", "true");
        var heading = document.createElement("h1");
        heading.textContent = "Product Not Found";
        var message = document.createElement("p");
        message.textContent = "This product may have been removed or the link is incorrect.";
        var link = document.createElement("a");
        link.href = "products.html";
        link.className = "btn btn-secondary";
        link.textContent = "RETURN TO PRODUCTS";
        wrapper.append(icon, heading, message, link);
        detailsContainer.appendChild(wrapper);
        document.title = "CARTCADE | Product Not Found";
    }
    function addProductToCart(quantity, redirectToCart) {
        if (!selectedProduct || selectedProduct.stock <= 0) {
            showMessage("This product is currently unavailable.", true);
            return;
        }
        var cart = CartCade.getCart();
        var existingItem = cart.find(function (item) {
            return String(item.productId) === String(selectedProduct.id);
        });
        var currentQuantity = existingItem ? Number(existingItem.qty) || 0 : 0;
        if (currentQuantity + quantity > selectedProduct.stock) {
            showMessage("Only " + selectedProduct.stock + " item(s) are available.", true);
            return;
        }
        if (existingItem) {
            existingItem.qty = currentQuantity + quantity;
        }
        else {
            cart.push({ productId: selectedProduct.id, qty: quantity });
        }
        CartCade.saveCart(cart);
        CartCade.recordAction("cart", { productId: selectedProduct.id });
        updateCartCount();
        showMessage(selectedProduct.name + " added to your cart!", false);
        if (redirectToCart) {
            window.location.href = "cart.html";
        }
    }
    function showMessage(message, isError) {
        var messageElement = document.getElementById("detailsMessage");
        messageElement.textContent = message;
        messageElement.classList.toggle("error", Boolean(isError));
    }
    function createElement(tagName, className, text) {
        var element = document.createElement(tagName);
        if (className) {
            element.className = className;
        }
        if (text !== undefined) {
            element.textContent = text;
        }
        return element;
    }
    function displayProduct() {
        document.title = "CARTCADE | " + selectedProduct.name;
        detailsContainer.replaceChildren();
        var imagePanel = createElement("div", "details-image-panel");
        var badge = createElement("span", "details-image-badge", selectedProduct.badge);
        var image = createElement("img");
        image.src = selectedProduct.image;
        image.alt = selectedProduct.alt;
        image.onerror = function () {
            image.onerror = null;
            image.src = "assets/images/product-fallback.svg";
        };
        imagePanel.append(badge, image);
        var info = createElement("div", "details-info");
        var category = createElement("span", "product-category", selectedProduct.category);
        var name = createElement("h1", "", selectedProduct.name);
        var currentPrice = CartCadeGetEffectivePrice(selectedProduct);
        var price = createElement("p", "price", CartCadeFormatPrice(currentPrice));
        if (currentPrice < Number(selectedProduct.price)) {
            price.classList.add("sale-price");
            price.appendChild(createElement("span", "old-price", CartCadeFormatPrice(selectedProduct.price)));
        }
        var description = createElement("p", "description", selectedProduct.description);
        var stock = createElement("div", "details-stock");
        var stockDot = createElement("span", "details-stock-dot");
        var stockText = createElement("span", "", selectedProduct.stock > 0 ? selectedProduct.stock + " pieces available" : "Currently out of stock");
        stock.append(stockDot, stockText);
        var divider = createElement("div", "details-divider");
        var quantityRow = createElement("div", "details-quantity-row");
        var quantityLabel = createElement("label", "", "Quantity");
        quantityLabel.htmlFor = "productQuantity";
        var quantityControl = createElement("div", "quantity-control");
        var minusButton = createElement("button", "", "−");
        minusButton.type = "button";
        minusButton.setAttribute("aria-label", "Decrease quantity");
        var quantityInput = createElement("input");
        quantityInput.type = "number";
        quantityInput.id = "productQuantity";
        quantityInput.value = "1";
        quantityInput.min = "1";
        quantityInput.max = String(Math.max(1, Math.min(10, selectedProduct.stock)));
        quantityInput.inputMode = "numeric";
        var plusButton = createElement("button", "", "+");
        plusButton.type = "button";
        plusButton.setAttribute("aria-label", "Increase quantity");
        minusButton.addEventListener("click", function () {
            quantityInput.value = String(Math.max(1, Number(quantityInput.value) - 1));
        });
        plusButton.addEventListener("click", function () {
            quantityInput.value = String(Math.min(Number(quantityInput.max), Number(quantityInput.value) + 1));
        });
        quantityControl.append(minusButton, quantityInput, plusButton);
        quantityRow.append(quantityLabel, quantityControl);
        var actions = createElement("div", "details-actions");
        var addButton = createElement("button", "details-add-button", "ADD TO CART");
        addButton.type = "button";
        var buyButton = createElement("button", "details-buy-button", "BUY NOW");
        buyButton.type = "button";
        if (selectedProduct.stock <= 0) {
            addButton.disabled = true;
            buyButton.disabled = true;
            addButton.textContent = "OUT OF STOCK";
            buyButton.textContent = "UNAVAILABLE";
        }
        addButton.addEventListener("click", function () {
            var quantity = Math.floor(Number(quantityInput.value));
            if (!Number.isFinite(quantity) || quantity < 1) {
                quantity = 1;
            }
            quantity = Math.min(quantity, 10, selectedProduct.stock);
            quantityInput.value = String(quantity);
            addProductToCart(quantity, false);
        });
        buyButton.addEventListener("click", function () {
            var quantity = Math.floor(Number(quantityInput.value));
            if (!Number.isFinite(quantity) || quantity < 1) {
                quantity = 1;
            }
            quantity = Math.min(quantity, 10, selectedProduct.stock);
            quantityInput.value = String(quantity);
            addProductToCart(quantity, true);
        });
        var wishlistButton = createElement("button", "wishlist-button", CartCade.getWishlist().some(function (id) { return String(id) === String(selectedProduct.id); }) ? "♥ SAVED TO WISHLIST" : "♡ ADD TO WISHLIST");
        wishlistButton.type = "button";
        wishlistButton.addEventListener("click", function () {
            var added = CartCade.toggleWishlist(selectedProduct.id);
            wishlistButton.textContent = added ? "♥ SAVED TO WISHLIST" : "♡ ADD TO WISHLIST";
        });
        actions.append(addButton, buyButton, wishlistButton);
        var message = createElement("p", "details-message");
        message.id = "detailsMessage";
        message.setAttribute("role", "status");
        message.setAttribute("aria-live", "polite");
        var note = createElement("p", "details-prototype-note", "Prototype notice: product prices and stock are sample data. Orders and payments are simulated.");
        info.append(category, name, price, description, stock, divider, quantityRow, actions, message, note);
        detailsContainer.append(imagePanel, info);
    }
    function renderProductReviews() {
        var section = document.getElementById("product-reviews");
        if (!section || !selectedProduct)
            return;
        var reviews = CartCade.getProductReviews(selectedProduct.id);
        section.replaceChildren();
        var heading = createElement("h2", "", "Customer Reviews");
        var average = reviews.length ? reviews.reduce(function (sum, item) { return sum + Number(item.rating || 0); }, 0) / reviews.length : 0;
        var summary = createElement("p", "review-summary", reviews.length ? average.toFixed(1) + " / 5 · " + reviews.length + (reviews.length === 1 ? " review" : " reviews") : "No reviews yet.");
        section.append(heading, summary);
        if (CartCade.getCurrentUser() && CartCade.canReviewProduct(selectedProduct.id)) {
            var form = document.createElement("form");
            form.className = "review-form";
            form.innerHTML = '<label for="review-rating">Your rating</label><select id="review-rating" required><option value="5">5 - Excellent</option><option value="4">4 - Good</option><option value="3">3 - Average</option><option value="2">2 - Fair</option><option value="1">1 - Poor</option></select><label for="review-comment">Your review</label><textarea id="review-comment" maxlength="300" minlength="3" required placeholder="Share your experience (up to 300 characters)"></textarea><button type="submit" class="btn btn-primary">POST REVIEW</button><p class="review-note">Reviews are available to signed-in customers who have ordered this product.</p>';
            form.addEventListener("submit", function (event) {
                event.preventDefault();
                var ok = CartCade.saveProductReview(selectedProduct.id, document.getElementById("review-rating").value, document.getElementById("review-comment").value);
                if (ok)
                    renderProductReviews();
                else
                    window.alert("We could not save your review. Please check your input.");
            });
            section.appendChild(form);
        }
        else {
            var note = createElement("p", "review-note", CartCade.getCurrentUser() ? "You can review this product after placing an order for it." : "Log in and purchase this product to leave a review.");
            section.appendChild(note);
        }
        var list = document.createElement("div");
        list.className = "review-list";
        reviews.forEach(function (review) {
            var card = document.createElement("article");
            card.className = "review-card";
            var name = createElement("strong", "", review.username || "Cartcade Customer");
            var stars = createElement("span", "review-stars", "★".repeat(Math.max(1, Math.min(5, Number(review.rating) || 1))));
            var comment = createElement("p", "", review.comment || "");
            card.append(name, stars, comment);
            list.appendChild(card);
        });
        section.appendChild(list);
    }
    if (selectedProduct) {
        CartCade.addRecentlyViewed(selectedProduct.id);
        CartCade.recordAction("view", { productId: selectedProduct.id });
        displayProduct();
        renderProductReviews();
    }
    else {
        showNotFound();
    }
    updateCartCount();
})();
