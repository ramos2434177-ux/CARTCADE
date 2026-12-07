// CARTCADE - product listing page based on the submitted member work.
// Product data and cart storage are shared with the rest of the website.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    var productGrid = document.getElementById("productGrid");
    if (!productGrid) {
        return;
    }
    var searchInput = document.getElementById("searchInput");
    var categoryFilter = document.getElementById("categoryFilter");
    var sortFilter = document.getElementById("sortFilter");
    var availabilityFilter = document.getElementById("availabilityFilter");
    var noProducts = document.getElementById("noProducts");
    var productCount = document.getElementById("productCount");
    var clearFiltersButton = document.getElementById("clearFiltersButton");
    var toast = document.getElementById("cart-toast");
    var toastTimer = null;
    function getCart() {
        try {
            return CartCade.getCart();
        }
        catch (error) {
            console.error("Unable to read the Cartcade cart:", error);
            return [];
        }
    }
    function updateCartCount() {
        var cart = getCart();
        var count = cart.reduce(function (total, item) {
            return total + Math.max(0, Number(item.qty) || 0);
        }, 0);
        document.querySelectorAll("#cart-count, .cart-count strong").forEach(function (element) {
            element.textContent = String(count);
        });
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
        }, 2400);
    }
    function addToCart(productId) {
        var product = CartCadeGetProduct(productId);
        if (!product || product.stock <= 0) {
            showToast("This product is currently unavailable.");
            return;
        }
        var cart = getCart();
        var existingItem = cart.find(function (item) {
            return String(item.productId) === String(product.id);
        });
        if (existingItem) {
            if (Number(existingItem.qty) >= product.stock) {
                showToast("You have reached the available stock for this item.");
                return;
            }
            existingItem.qty = (Number(existingItem.qty) || 0) + 1;
        }
        else {
            cart.push({ productId: product.id, qty: 1 });
        }
        CartCade.saveCart(cart);
        CartCade.recordAction("cart", { productId: product.id });
        updateCartCount();
        showToast(product.name + " added to your cart!");
    }
    function openQuickView(product) {
        var modal = document.getElementById("quick-view-modal");
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "quick-view-modal";
            modal.className = "quick-view-modal";
            modal.innerHTML = '<div class="quick-view-backdrop" data-close-quick></div><section class="quick-view-card" role="dialog" aria-modal="true" aria-labelledby="quick-view-title"><button type="button" class="quick-view-close" data-close-quick aria-label="Close">×</button><img id="quick-view-image" alt=""><div><span id="quick-view-category"></span><h2 id="quick-view-title"></h2><p id="quick-view-description"></p><strong id="quick-view-price"></strong><div class="quick-view-actions"><a id="quick-view-details" class="details-btn">FULL DETAILS</a><button type="button" id="quick-view-add" class="cart-btn">ADD TO CART</button></div></div></section>';
            document.body.appendChild(modal);
            modal.addEventListener("click", function (event) {
                if (event.target.closest("[data-close-quick]"))
                    modal.classList.remove("open");
            });
            document.addEventListener("keydown", function (event) { if (event.key === "Escape")
                modal.classList.remove("open"); });
        }
        var quickViewImage = document.getElementById("quick-view-image");
        quickViewImage.src = product.image || "assets/images/product-fallback.svg";
        quickViewImage.alt = product.alt || product.name;
        quickViewImage.onerror = function () {
            quickViewImage.onerror = null;
            quickViewImage.src = "assets/images/product-fallback.svg";
        };
        document.getElementById("quick-view-category").textContent = product.category;
        document.getElementById("quick-view-title").textContent = product.name;
        document.getElementById("quick-view-description").textContent = product.description;
        document.getElementById("quick-view-price").textContent = CartCadeFormatPrice(CartCadeGetEffectivePrice(product));
        document.getElementById("quick-view-details").href = "product-details.html?id=" + encodeURIComponent(product.id);
        var add = document.getElementById("quick-view-add");
        add.disabled = Number(product.stock) <= 0;
        add.onclick = function () { addToCart(product.id); modal.classList.remove("open"); };
        modal.classList.add("open");
    }
    function createProductCard(product) {
        var card = document.createElement("article");
        card.className = "product-card";
        var imageLink = document.createElement("a");
        imageLink.className = "product-image-link";
        imageLink.href = "product-details.html?id=" + encodeURIComponent(product.id);
        imageLink.setAttribute("aria-label", "View details for " + product.name);
        var image = document.createElement("img");
        image.src = product.image;
        image.alt = product.alt;
        image.loading = "lazy";
        image.onerror = function () {
            image.onerror = null;
            image.src = "assets/images/product-fallback.svg";
        };
        imageLink.appendChild(image);
        var badge = document.createElement("span");
        badge.className = "product-badge";
        badge.textContent = product.badge;
        imageLink.appendChild(badge);
        var info = document.createElement("div");
        info.className = "product-info";
        var category = document.createElement("span");
        category.className = "product-category";
        category.textContent = product.category;
        var name = document.createElement("h3");
        name.textContent = product.name;
        var description = document.createElement("p");
        description.className = "product-description";
        description.textContent = product.description;
        var price = document.createElement("p");
        price.className = "product-price";
        var currentPrice = CartCadeGetEffectivePrice(product);
        price.textContent = CartCadeFormatPrice(currentPrice);
        if (currentPrice < Number(product.price)) {
            price.classList.add("sale-price");
            var oldPrice = document.createElement("span");
            oldPrice.className = "old-price";
            oldPrice.textContent = CartCadeFormatPrice(product.price);
            price.appendChild(oldPrice);
        }
        var stock = document.createElement("span");
        stock.className = "product-stock";
        stock.textContent = product.stock > 0 ? product.stock + " available" : "Out of stock";
        var buttons = document.createElement("div");
        buttons.className = "product-buttons";
        var detailsButton = document.createElement("a");
        detailsButton.className = "details-btn";
        detailsButton.href = "product-details.html?id=" + encodeURIComponent(product.id);
        detailsButton.textContent = "DETAILS";
        var quickButton = document.createElement("button");
        quickButton.type = "button";
        quickButton.className = "details-btn quick-view-button";
        quickButton.textContent = "QUICK VIEW";
        quickButton.addEventListener("click", function () { openQuickView(product); });
        var wishButton = document.createElement("button");
        wishButton.type = "button";
        wishButton.className = "wishlist-button";
        var isSaved = CartCade.getWishlist().some(function (id) { return String(id) === String(product.id); });
        wishButton.textContent = isSaved ? "♥ SAVED" : "♡ SAVE";
        wishButton.setAttribute("aria-pressed", isSaved ? "true" : "false");
        wishButton.addEventListener("click", function () {
            var added = CartCade.toggleWishlist(product.id);
            wishButton.textContent = added ? "♥ SAVED" : "♡ SAVE";
            wishButton.setAttribute("aria-pressed", added ? "true" : "false");
            showToast(added ? "Added to your wishlist." : "Removed from your wishlist.");
        });
        var cartButton = document.createElement("button");
        cartButton.type = "button";
        cartButton.className = "cart-btn";
        cartButton.textContent = "ADD TO CART";
        cartButton.disabled = product.stock <= 0;
        cartButton.addEventListener("click", function () {
            addToCart(product.id);
        });
        buttons.append(detailsButton, quickButton, cartButton);
        buttons.appendChild(wishButton);
        info.append(category, name, description, price, stock, buttons);
        card.append(imageLink, info);
        return card;
    }
    function displayProducts(productList) {
        productGrid.replaceChildren();
        if (productList.length === 0) {
            noProducts.hidden = false;
            productGrid.hidden = true;
        }
        else {
            noProducts.hidden = true;
            productGrid.hidden = false;
            productList.forEach(function (product) {
                productGrid.appendChild(createProductCard(product));
            });
        }
        if (productCount) {
            productCount.textContent = productList.length + (productList.length === 1 ? " PRODUCT" : " PRODUCTS");
        }
    }
    function filterProducts() {
        var searchText = searchInput.value.trim().toLowerCase();
        var selectedCategory = categoryFilter.value;
        var filteredProducts = CartCadeProducts.filter(function (product) {
            var matchesSearch = product.name.toLowerCase().includes(searchText) ||
                product.description.toLowerCase().includes(searchText) ||
                product.category.toLowerCase().includes(searchText);
            var matchesCategory = selectedCategory === "all" ||
                product.category.toLowerCase() === selectedCategory;
            var matchesAvailability = !availabilityFilter || availabilityFilter.value !== "in-stock" || Number(product.stock) > 0;
            return matchesSearch && matchesCategory && matchesAvailability;
        });
        var sortValue = sortFilter ? sortFilter.value : "featured";
        filteredProducts.sort(function (a, b) {
            if (sortValue === "price-low")
                return CartCadeGetEffectivePrice(a) - CartCadeGetEffectivePrice(b);
            if (sortValue === "price-high")
                return CartCadeGetEffectivePrice(b) - CartCadeGetEffectivePrice(a);
            if (sortValue === "name")
                return a.name.localeCompare(b.name);
            if (sortValue === "newest")
                return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime() || Number(b.id) - Number(a.id);
            if (sortValue === "stock")
                return Number(b.stock) - Number(a.stock);
            return Number(a.id) - Number(b.id);
        });
        displayProducts(filteredProducts);
    }
    searchInput.addEventListener("input", filterProducts);
    categoryFilter.addEventListener("change", filterProducts);
    if (sortFilter)
        sortFilter.addEventListener("change", filterProducts);
    if (availabilityFilter)
        availabilityFilter.addEventListener("change", filterProducts);
    clearFiltersButton.addEventListener("click", function () {
        searchInput.value = "";
        categoryFilter.value = "all";
        if (sortFilter)
            sortFilter.value = "featured";
        if (availabilityFilter)
            availabilityFilter.value = "all";
        filterProducts();
    });
    updateCartCount();
    filterProducts();
})();
