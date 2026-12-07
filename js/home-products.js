// CARTCADE - homepage popular products.
// Uses the same product list, images, names, and prices as the Shop page.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    var productGrid = document.getElementById("popular-product-grid");
    if (!productGrid || !Array.isArray(window.CartCadeProducts)) {
        return;
    }
    // The catalog is shared with Shop and product details.
    var popularProducts = window.CartCadeProducts.slice(0, 3).concat(window.CartCadeProducts.filter(function (product) { return Number(product.id) >= 9; }).slice(0, 3));
    function createProductCard(product) {
        var card = document.createElement("article");
        card.className = "product-card";
        var imageWrap = document.createElement("div");
        imageWrap.className = "product-image";
        var imageLink = document.createElement("a");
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
        imageWrap.appendChild(imageLink);
        var info = document.createElement("div");
        info.className = "product-info";
        var name = document.createElement("h3");
        name.textContent = product.name;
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
        var link = document.createElement("a");
        link.href = "product-details.html?id=" + encodeURIComponent(product.id);
        link.className = "product-link";
        link.textContent = "View Product";
        info.append(name, price, link);
        card.append(imageWrap, info);
        return card;
    }
    productGrid.replaceChildren();
    popularProducts.forEach(function (product) {
        productGrid.appendChild(createProductCard(product));
    });
    function renderSmallProductSection(gridId, products, emptyText) {
        var grid = document.getElementById(gridId);
        if (!grid)
            return;
        grid.replaceChildren();
        products.forEach(function (product) { grid.appendChild(createProductCard(product)); });
        if (products.length === 0) {
            var empty = document.createElement("p");
            empty.textContent = emptyText;
            grid.appendChild(empty);
        }
    }
    var viewedIds = CartCade.getRecentlyViewed();
    var recentlyViewed = viewedIds.map(function (id) { return CartCadeGetProduct(id); }).filter(Boolean).slice(0, 4);
    renderSmallProductSection("recently-viewed-grid", recentlyViewed, "Your recently viewed products will appear here.");
    var lastViewed = recentlyViewed.length ? CartCadeGetProduct(recentlyViewed[0].id) : null;
    var recommended = window.CartCadeProducts.filter(function (product) {
        return Number(product.stock) > 0 && (!lastViewed || product.category === lastViewed.category) && (!lastViewed || String(product.id) !== String(lastViewed.id));
    }).slice(0, 4);
    if (recommended.length < 2) {
        window.CartCadeProducts.filter(function (product) {
            return Number(product.stock) > 0 && recommended.every(function (item) { return String(item.id) !== String(product.id); });
        }).slice(0, 4 - recommended.length).forEach(function (product) { recommended.push(product); });
    }
    renderSmallProductSection("recommended-product-grid", recommended, "New recommendations will appear here.");
    var countdown = document.getElementById("flash-sale-countdown");
    if (countdown) {
        function updateSaleTimer() {
            var left = Math.max(0, CartCade.getFlashSaleEnd() - Date.now());
            var hours = Math.floor(left / 3600000);
            var minutes = Math.floor((left % 3600000) / 60000);
            var seconds = Math.floor((left % 60000) / 1000);
            countdown.textContent = String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
        }
        updateSaleTimer();
        window.setInterval(updateSaleTimer, 1000);
    }
    if (popularProducts.length === 0) {
        var emptyMessage = document.createElement("p");
        emptyMessage.textContent = "No products are available yet.";
        productGrid.appendChild(emptyMessage);
    }
})();
