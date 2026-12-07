(async function () {
    "use strict";
    if (window.CartCadeCloudData && window.CartCadeCloudData.ready) await window.CartCadeCloudData.ready;
    if (window.CartCadeSupabaseAuth) {
        await window.CartCadeSupabaseAuth.ready;
    }
    var user = CartCade.getCurrentUser();
    if (!user) {
        window.location.href = "login.html?next=account.html";
        return;
    }
    function byId(id) { return document.getElementById(id); }
    byId("account-name").textContent = user.username;
    byId("account-email").textContent = user.email;
    byId("profile-username").value = user.username;
    byId("profile-email").value = user.email;
    byId("account-coins").textContent = CartCade.getCoinBalance().toLocaleString();
    var orders = CartCade.getOrders().filter(function (order) { return String(order.userId) === String(user.id); });
    byId("account-orders").textContent = orders.length;
    var wishlist = CartCade.getWishlist();
    byId("account-wishlist-count").textContent = wishlist.length;
    var vouchers = CartCade.getVouchers();
    var availableVouchers = vouchers.filter(function (voucher) { return !voucher.usedAt; });
    byId("account-vouchers").textContent = availableVouchers.length;
    var progress = CartCade.getProgress();
    byId("account-achievements").textContent = progress.achievements.length;
    var achievementPreview = byId("account-achievement-preview");
    CartCade.getAchievementCatalog().filter(function (item) { return progress.achievements.indexOf(item.id) !== -1; }).forEach(function (item) {
        var card = document.createElement("article");
        card.className = "achievement-card unlocked";
        var icon = document.createElement("span");
        icon.textContent = item.icon;
        var title = document.createElement("strong");
        title.textContent = item.title;
        var note = document.createElement("small");
        note.textContent = item.note;
        card.append(icon, title, note);
        achievementPreview.appendChild(card);
    });
    if (!achievementPreview.children.length)
        achievementPreview.textContent = "Your first badge will appear here after you explore Cartcade.";
    var voucherList = byId("account-voucher-list");
    availableVouchers.forEach(function (voucher) {
        var item = document.createElement("article");
        item.className = "account-order-card";
        var name = document.createElement("strong");
        name.textContent = Number(voucher.discount) + "% OFF";
        var code = document.createElement("code");
        code.textContent = voucher.code;
        var status = document.createElement("span");
        status.textContent = "AVAILABLE";
        item.append(name, code, status);
        voucherList.appendChild(item);
    });
    if (!voucherList.children.length)
        voucherList.textContent = "You do not have any available vouchers yet.";
    var grid = byId("account-wishlist-grid");
    grid.replaceChildren();
    wishlist.forEach(function (id) {
        var product = CartCadeGetProduct(id);
        if (!product)
            return;
        var card = document.createElement("article");
        card.className = "product-card";
        var img = document.createElement("img");
        img.src = product.image || "assets/images/product-fallback.svg";
        img.alt = product.alt || product.name;
        var body = document.createElement("div");
        body.className = "product-info";
        var name = document.createElement("h3");
        name.textContent = product.name;
        var price = document.createElement("p");
        price.className = "product-price";
        price.textContent = CartCadeFormatPrice(CartCadeGetEffectivePrice(product));
        var link = document.createElement("a");
        link.href = "product-details.html?id=" + encodeURIComponent(product.id);
        link.className = "details-btn";
        link.textContent = "VIEW PRODUCT";
        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "wishlist-button";
        remove.textContent = "REMOVE";
        remove.addEventListener("click", function () { CartCade.toggleWishlist(product.id); window.location.reload(); });
        body.append(name, price, link, remove);
        card.append(img, body);
        grid.appendChild(card);
    });
    if (!grid.children.length)
        grid.textContent = "Your wishlist is empty. Save products from the Shop page to see them here.";
    var orderList = byId("account-orders-list");
    orders.sort(function (a, b) { return new Date(b.date || b.createdAt || 0) - new Date(a.date || a.createdAt || 0); });
    orders.forEach(function (order) {
        var card = document.createElement("article");
        card.className = "account-order-card";
        var title = document.createElement("strong");
        title.textContent = order.orderNumber || ("CC-" + order.id);
        var status = document.createElement("span");
        status.textContent = (order.deliveryStatus || order.status || "Processing") + " · " + (order.paymentStatus || "Pending");
        var total = document.createElement("b");
        total.textContent = CartCadeFormatPrice(order.total);
        var date = document.createElement("small");
        date.textContent = new Date(order.date || order.createdAt || Date.now()).toLocaleDateString("en-PH");
        var track = document.createElement("a");
        track.href = "order-confirmation.html?order=" + encodeURIComponent(order.orderNumber || "");
        track.textContent = "TRACK ORDER";
        card.append(title, status, total, date, track);
        orderList.appendChild(card);
    });
    if (!orderList.children.length)
        orderList.textContent = "You have not placed any orders yet.";
    byId("profile-form").addEventListener("submit", async function (event) {
        event.preventDefault();
        var username = byId("profile-username").value.trim();
        if (username.length < 3) {
            byId("profile-message").textContent = "Username must be at least 3 characters.";
            return;
        }
        byId("profile-message").textContent = "Saving profile...";
        var update = await window.CartCadeSupabaseAuth.updateUsername(username);
        if (update.error) {
            byId("profile-message").textContent = update.error.message || "Unable to update your username.";
            return;
        }
        user.username = update.profile.username;
        byId("account-name").textContent = user.username;
        byId("profile-username").value = user.username;
        byId("profile-message").textContent = "Profile updated.";
    });
    byId("logout-button").addEventListener("click", async function () { await CartCade.logout(); window.location.href = "index.html"; });
})();
