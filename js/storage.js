// storage.js - shared data for the whole CartCade 
// load FIRST on every page: <script src="js/storage.js"></script>
// lahat gagamit ng CartCade.something() never galawin localStorage directly.
var CartCade = {};
// Number of coins a new account starts with
CartCade.welcomeCoins = 0;
// ---users ---
CartCade.getUsers = function () {
    var data = localStorage.getItem("cartcade_users");
    var users = [];
    if (data !== null) {
        try {
            users = JSON.parse(data);
            if (!Array.isArray(users)) {
                users = [];
            }
        }
        catch (error) {
            users = [];
        }
    }
    var supabaseProfile = null;
    try {
        supabaseProfile = JSON.parse(localStorage.getItem("cartcade_supabase_profile") || "null");
    }
    catch (error) {
        supabaseProfile = null;
    }
    if (supabaseProfile && !users.some(function (user) { return String(user.id) === String(supabaseProfile.id); })) {
        users.push(supabaseProfile);
    }
    return users;
};
CartCade.saveUsers = function (users) {
    localStorage.setItem("cartcade_users", JSON.stringify(users));
};
// Account creation and password verification are handled by Supabase Auth.
CartCade.logout = function () {
    if (window.CartCadeSupabaseAuth) {
        return window.CartCadeSupabaseAuth.signOut();
    }
    localStorage.removeItem("cartcade_session");
    localStorage.removeItem("cartcade_supabase_profile");
    return Promise.resolve({ error: null });
};
// Returns the signed-in Supabase profile when Supabase authentication is enabled.
// Legacy local accounts remain stored for reference, but are no longer used to sign in.
CartCade.getCurrentUser = function () {
    if (window.CARTCADE_SUPABASE_ENABLED) {
        try {
            var profile = JSON.parse(localStorage.getItem("cartcade_supabase_profile") || "null");
            return profile && profile.id ? profile : null;
        }
        catch (error) {
            console.error("Unable to read the Cartcade Supabase profile:", error);
            return null;
        }
    }
    var id = localStorage.getItem("cartcade_session");
    if (id === null) {
        return null;
    }
    var users = CartCade.getUsers();
    for (var i = 0; i < users.length; i++) {
        if (String(users[i].id) === id) {
            return users[i];
        }
    }
    return null;
};
// Put this at the top of pages that need a login. Sends visitors to login.html.
CartCade.requireLogin = function () {
    var user = CartCade.getCurrentUser();
    if (user === null) {
        window.location.href = "login.html";
    }
    return user;
};
// Saves the logged-in user's changed data (use after you change user.coins, etc.)
CartCade.saveCurrentUser = function (user) {
    if (window.CARTCADE_SUPABASE_ENABLED && user) {
        var cachedProfile = CartCade.getCurrentUser();
        if (cachedProfile && String(cachedProfile.id) === String(user.id)) {
            var updatedProfile = Object.assign({}, cachedProfile, {
                username: user.username,
                email: user.email,
                coins: Math.max(0, Math.floor(Number(user.coins) || 0))
            });
            localStorage.setItem("cartcade_supabase_profile", JSON.stringify(updatedProfile));
            return;
        }
    }
    var users = CartCade.getUsers();
    for (var i = 0; i < users.length; i++) {
        if (users[i].id === user.id) {
            users[i] = user;
        }
    }
    CartCade.saveUsers(users);
};
// ---------- Shared product catalog ----------
// The catalog is saved separately from the original seed data so admin edits
// remain available to the Shop, Product Details, Cart, and Checkout pages.
CartCade.getProducts = function () {
    if (window.CARTCADE_PRODUCTS_FROM_SUPABASE && Array.isArray(window.CartCadeProducts)) {
        return window.CartCadeProducts;
    }
    try {
        var saved = localStorage.getItem("cartcade_products");
        if (saved !== null) {
            var products = JSON.parse(saved);
            return Array.isArray(products) ? products : [];
        }
    }
    catch (error) {
        console.error("Unable to read Cartcade products:", error);
    }
    return Array.isArray(window.CartCadeProducts) ? window.CartCadeProducts : [];
};
CartCade.saveProducts = function (products) {
    if (!Array.isArray(products)) {
        return false;
    }
    try {
        localStorage.setItem("cartcade_products", JSON.stringify(products));
        window.CartCadeProducts = products;
        return true;
    }
    catch (error) {
        console.error("Unable to save Cartcade products:", error);
        return false;
    }
};
// ---------- Shared Shop Coins and reward history ----------
// Keep the existing localStorage names so previously earned guest coins and
// reward records remain available in this prototype.
CartCade.getCoinBalance = function () {
    var user = CartCade.getCurrentUser();
    if (user !== null) {
        return Math.max(0, Math.floor(Number(user.coins) || 0));
    }
    var savedCoins = localStorage.getItem("shoprpgCoins");
    var oldFlashCoins = localStorage.getItem("totalShopCoins");
    // Flash Sale Frenzy previously used its own balance key. Merge that older
    // guest balance into the shared key once, then remove the old separate key.
    if (oldFlashCoins !== null) {
        var currentGuestCoins = Math.max(0, Math.floor(Number(savedCoins) || 0));
        var importedCoins = Math.max(0, Math.floor(Number(oldFlashCoins) || 0));
        savedCoins = String(currentGuestCoins + importedCoins);
        localStorage.setItem("shoprpgCoins", savedCoins);
        localStorage.removeItem("totalShopCoins");
    }
    return Math.max(0, Math.floor(Number(savedCoins) || 0));
};
CartCade.setCoinBalance = function (amount) {
    var safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
    var user = CartCade.getCurrentUser();
    if (user !== null) {
        user.coins = safeAmount;
        CartCade.saveCurrentUser(user);
    }
    else {
        localStorage.setItem("shoprpgCoins", String(safeAmount));
    }
    // Notify any visible Shop Coins navigation displays in this tab.
    try {
        window.dispatchEvent(new CustomEvent("cartcade:coins-updated", {
            detail: { balance: safeAmount }
        }));
    }
    catch (error) {
        // The balance is already saved; the event is only a display convenience.
    }
    return safeAmount;
};
function readAllRewardHistory() {
    try {
        var history = JSON.parse(localStorage.getItem("shoprpgRewardHistory") || "[]");
        return Array.isArray(history) ? history : [];
    }
    catch (error) {
        console.error("Unable to read Cartcade reward history:", error);
        return [];
    }
}
CartCade.getRewardHistory = function () {
    var history = readAllRewardHistory();
    var user = CartCade.getCurrentUser();
    // Reward records are stored together to preserve the original storage key,
    // but each customer only sees their own records. Older records without a
    // userId remain visible to guests as legacy guest activity.
    if (user) {
        return history.filter(function (record) {
            return record && String(record.userId) === String(user.id);
        });
    }
    return history.filter(function (record) {
        return record && (record.userId === null || record.userId === undefined || record.userId === "");
    });
};
CartCade.addRewardHistory = function (record) {
    if (!record || typeof record !== "object") {
        return false;
    }
    try {
        // Read the complete list here, not the filtered public getter, so writing
        // a new entry never overwrites another account's existing history.
        var history = readAllRewardHistory();
        var user = CartCade.getCurrentUser();
        var safeRecord = {
            type: record.type === "spent" ? "spent" : "earned",
            activity: String(record.activity || record.game || "SHOP COINS"),
            game: String(record.game || record.activity || "SHOP COINS"),
            coins: Math.max(0, Math.floor(Number(record.coins) || 0)),
            score: Number.isFinite(Number(record.score)) ? Number(record.score) : null,
            description: String(record.description || ""),
            userId: user ? user.id : null,
            date: record.date || new Date().toISOString()
        };
        history.unshift(safeRecord);
        localStorage.setItem("shoprpgRewardHistory", JSON.stringify(history.slice(0, 100)));
        return true;
    }
    catch (error) {
        console.error("Unable to save Cartcade reward history:", error);
        return false;
    }
};
// Adds coins to either the signed-in account or the guest browser balance.
CartCade.addCoins = function (amount) {
    var safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
    if (safeAmount <= 0) {
        return CartCade.getCoinBalance();
    }
    var balance = CartCade.setCoinBalance(CartCade.getCoinBalance() + safeAmount);
    if (window.CartCadeCloudData && CartCadeCloudData.isSignedIn()) {
        CartCadeCloudData.changeCoins(safeAmount, "earned", { activity: "SHOP COINS", game: "CARTCADE" })
            .catch(function (error) { console.error("Unable to sync Shop Coins:", error); });
    }
    return balance;
};
// Shared helper for mini-games: add the balance and record the earning once.
CartCade.awardCoins = function (amount, details) {
    var safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
    var balance = CartCade.setCoinBalance(CartCade.getCoinBalance() + safeAmount);
    var info = details || {};
    if (safeAmount > 0) {
        CartCade.addRewardHistory({
            type: "earned",
            activity: info.activity || info.game || "MINI-GAME",
            game: info.game || info.activity || "MINI-GAME",
            coins: safeAmount,
            score: info.score,
            description: info.description || ""
        });
        if (window.CartCadeCloudData && CartCadeCloudData.isSignedIn()) {
            CartCadeCloudData.changeCoins(safeAmount, "earned", info)
                .catch(function (error) { console.error("Unable to sync game reward:", error); });
        }
    }
    if (typeof CartCade.recordAction === "function") {
        CartCade.recordAction("game", { coins: safeAmount, game: info.game || info.activity || "MINI-GAME" });
    }
    return { earnedCoins: safeAmount, balance: balance };
};
// Returns false when the balance is insufficient. A supplied history record
// makes a successful spend appear in the same activity history as earnings.
CartCade.spendCoins = function (amount, historyDetails) {
    var safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
    if (safeAmount <= 0 || CartCade.getCoinBalance() < safeAmount) {
        return false;
    }
    CartCade.setCoinBalance(CartCade.getCoinBalance() - safeAmount);
    if (historyDetails) {
        var info = historyDetails;
        CartCade.addRewardHistory({
            type: "spent",
            activity: info.activity || "VOUCHER REDEMPTION",
            game: info.game || "REWARDS",
            coins: safeAmount,
            score: null,
            description: info.description || ""
        });
        if (window.CartCadeCloudData && CartCadeCloudData.isSignedIn()) {
            CartCadeCloudData.changeCoins(safeAmount, "spent", info)
                .catch(function (error) { console.error("Unable to sync Shop Coin spending:", error); });
        }
        if (String(info.activity || "").toUpperCase() === "VOUCHER REDEMPTION" && typeof CartCade.recordAction === "function") {
            CartCade.recordAction("voucher", info);
        }
    }
    return true;
};
// ---------- Voucher storage ----------
CartCade.getVoucherStorageKey = function () {
    var user = CartCade.getCurrentUser();
    return user ? "cartcade_vouchers_user_" + user.id : "cartcade_guest_vouchers";
};
CartCade.getAppliedVoucherStorageKey = function () {
    var user = CartCade.getCurrentUser();
    return user ? "cartcade_applied_voucher_user_" + user.id : "cartcade_guest_applied_voucher";
};
CartCade.getVouchers = function () {
    try {
        var vouchers = JSON.parse(localStorage.getItem(CartCade.getVoucherStorageKey()) || "[]");
        return Array.isArray(vouchers) ? vouchers : [];
    }
    catch (error) {
        console.error("Unable to read Cartcade vouchers:", error);
        return [];
    }
};
CartCade.saveVouchers = function (vouchers) {
    if (!Array.isArray(vouchers)) {
        return false;
    }
    try {
        localStorage.setItem(CartCade.getVoucherStorageKey(), JSON.stringify(vouchers));
        return true;
    }
    catch (error) {
        console.error("Unable to save Cartcade vouchers:", error);
        return false;
    }
};
CartCade.getAppliedVoucher = function () {
    try {
        var saved = localStorage.getItem(CartCade.getAppliedVoucherStorageKey());
        return saved ? JSON.parse(saved) : null;
    }
    catch (error) {
        console.error("Unable to read the applied Cartcade voucher:", error);
        return null;
    }
};
CartCade.saveAppliedVoucher = function (voucher) {
    try {
        var key = CartCade.getAppliedVoucherStorageKey();
        if (!voucher) {
            localStorage.removeItem(key);
        }
        else {
            localStorage.setItem(key, JSON.stringify(voucher));
        }
        return true;
    }
    catch (error) {
        console.error("Unable to save the applied Cartcade voucher:", error);
        return false;
    }
};
CartCade.getAvailableVoucher = function (code) {
    if (!code) {
        return null;
    }
    var vouchers = CartCade.getVouchers();
    for (var i = 0; i < vouchers.length; i++) {
        if (vouchers[i].code === code && !vouchers[i].usedAt) {
            var discount = Math.min(100, Math.max(0, Number(vouchers[i].discount) || 0));
            if (discount > 0) {
                return vouchers[i];
            }
        }
    }
    return null;
};
CartCade.useVoucher = function (code, orderNumber) {
    var vouchers = CartCade.getVouchers();
    var found = false;
    for (var i = 0; i < vouchers.length; i++) {
        if (vouchers[i].code === code && !vouchers[i].usedAt) {
            vouchers[i].usedAt = new Date().toISOString();
            vouchers[i].usedOrderNumber = String(orderNumber || "");
            found = true;
            break;
        }
    }
    if (!found || !CartCade.saveVouchers(vouchers)) {
        return false;
    }
    CartCade.saveAppliedVoucher(null);
    return true;
};
// ---------- Cart and orders (Members 2 and 3) ----------
// Cart looks like: [ { productId: 1, qty: 2 }, { productId: 4, qty: 1 } ]
CartCade.getCart = function () {
    var data = localStorage.getItem("cartcade_cart");
    if (data === null) {
        return [];
    }
    return JSON.parse(data);
};
CartCade.saveCart = function (cart) {
    if (!Array.isArray(cart)) {
        return false;
    }
    try {
        localStorage.setItem("cartcade_cart", JSON.stringify(cart));
        if (window.CartCadeCloudCart && typeof window.CartCadeCloudCart.sync === "function") {
            window.CartCadeCloudCart.sync(cart);
        }
        return true;
    }
    catch (error) {
        console.error("Unable to save Cartcade cart:", error);
        return false;
    }
};
// Orders look like: [ { id: 1, userId: 123, items: [...], total: 49.99, date: "..." } ]
CartCade.getOrders = function () {
    var data = localStorage.getItem("cartcade_orders");
    if (data === null) {
        return [];
    }
    return JSON.parse(data);
};
CartCade.saveOrders = function (orders) {
    if (!Array.isArray(orders)) {
        return false;
    }
    try {
        localStorage.setItem("cartcade_orders", JSON.stringify(orders));
        return true;
    }
    catch (error) {
        console.error("Unable to save Cartcade orders:", error);
        return false;
    }
};
// ---------- Cartcade enhancements (wishlist, activity, progress, and reviews) ----------
CartCade.getCustomerStorageKey = function (base) {
    var user = CartCade.getCurrentUser();
    return base + (user ? "_user_" + user.id : "_guest");
};
CartCade.getWishlist = function () {
    try {
        var saved = JSON.parse(localStorage.getItem(CartCade.getCustomerStorageKey("cartcade_wishlist")) || "[]");
        return Array.isArray(saved) ? saved : [];
    }
    catch (error) {
        return [];
    }
};
CartCade.saveWishlist = function (ids) {
    if (!Array.isArray(ids))
        return false;
    try {
        localStorage.setItem(CartCade.getCustomerStorageKey("cartcade_wishlist"), JSON.stringify(ids));
        return true;
    }
    catch (error) {
        return false;
    }
};
CartCade.toggleWishlist = function (productId) {
    var ids = CartCade.getWishlist();
    var index = ids.findIndex(function (id) { return String(id) === String(productId); });
    var saved;
    if (index >= 0) {
        ids.splice(index, 1);
        saved = false;
    }
    else {
        ids.unshift(productId);
        saved = true;
    }
    CartCade.saveWishlist(ids);
    return saved;
};
CartCade.getRecentlyViewed = function () {
    try {
        var saved = JSON.parse(localStorage.getItem(CartCade.getCustomerStorageKey("cartcade_recently_viewed")) || "[]");
        return Array.isArray(saved) ? saved : [];
    }
    catch (error) {
        return [];
    }
};
CartCade.addRecentlyViewed = function (productId) {
    var ids = CartCade.getRecentlyViewed().filter(function (id) { return String(id) !== String(productId); });
    ids.unshift(productId);
    try {
        localStorage.setItem(CartCade.getCustomerStorageKey("cartcade_recently_viewed"), JSON.stringify(ids.slice(0, 8)));
    }
    catch (error) {
        console.error("Unable to save recently viewed products:", error);
    }
};
CartCade.getFlashSaleEnd = function () {
    var key = "cartcade_flash_sale_ends";
    var end = Number(localStorage.getItem(key)) || 0;
    if (!end || end <= Date.now()) {
        end = Date.now() + (24 * 60 * 60 * 1000);
        localStorage.setItem(key, String(end));
    }
    return end;
};
CartCadeGetEffectivePrice = function (product) {
    if (!product)
        return 0;
    var base = Math.max(0, Number(product.price) || 0);
    var sale = Number(product.salePrice);
    // Older browsers may already have a saved catalog without the new salePrice fields.
    // Keep the two original featured deals available without replacing that saved catalog.
    if (!Number.isFinite(sale)) {
        if (String(product.id) === "1")
            sale = base - 100;
        else if (String(product.id) === "2")
            sale = base - 150;
    }
    var saleIsValid = Number.isFinite(sale) && sale > 0 && sale < base && Date.now() < CartCade.getFlashSaleEnd();
    return saleIsValid ? sale : base;
};
CartCade.getProgress = function () {
    var key = CartCade.getCustomerStorageKey("cartcade_progress");
    var defaults = {
        xp: 0,
        achievements: [],
        stats: { productViews: 0, cartAdds: 0, gameSessions: 0, coinsEarned: 0, purchases: 0, vouchers: 0 },
        mission: { date: new Date().toLocaleDateString("en-CA"), viewedProducts: [], cartAdds: 0, gamesPlayed: 0, ordersPlaced: 0, claimed: [] }
    };
    try {
        var saved = JSON.parse(localStorage.getItem(key) || "null");
        var progress = saved && typeof saved === "object" ? saved : defaults;
        progress.stats = Object.assign({}, defaults.stats, progress.stats || {});
        progress.achievements = Array.isArray(progress.achievements) ? progress.achievements : [];
        if (!progress.mission || progress.mission.date !== defaults.mission.date)
            progress.mission = defaults.mission;
        progress.mission.viewedProducts = Array.isArray(progress.mission.viewedProducts) ? progress.mission.viewedProducts : [];
        progress.mission.claimed = Array.isArray(progress.mission.claimed) ? progress.mission.claimed : [];
        return progress;
    }
    catch (error) {
        return defaults;
    }
};
CartCade.saveProgress = function (progress) {
    try {
        localStorage.setItem(CartCade.getCustomerStorageKey("cartcade_progress"), JSON.stringify(progress));
        return true;
    }
    catch (error) {
        console.error("Unable to save Cartcade progress:", error);
        return false;
    }
};
CartCade.getLevelInfo = function (xp) {
    var points = Math.max(0, Number(xp) || 0);
    var levels = [
        { name: "Bronze", min: 0, next: 100 },
        { name: "Silver", min: 100, next: 250 },
        { name: "Gold", min: 250, next: 500 },
        { name: "Platinum", min: 500, next: 1000 },
        { name: "Diamond", min: 1000, next: 1000 }
    ];
    var current = levels[0];
    levels.forEach(function (level) { if (points >= level.min)
        current = level; });
    return { name: current.name, xp: points, min: current.min, next: current.next, progress: current.next === current.min ? 100 : Math.min(100, ((points - current.min) / (current.next - current.min)) * 100) };
};
CartCade.getAchievementCatalog = function () {
    return [
        { id: "first-view", title: "Curious Shopper", note: "View your first product", icon: "search" },
        { id: "first-cart", title: "Cart Starter", note: "Add your first item to the cart", icon: "cart" },
        { id: "first-game", title: "Arcade Rookie", note: "Complete your first rewarded game", icon: "arcade" },
        { id: "coin-100", title: "Coin Collector", note: "Earn 100 Shop Coins in total", icon: "coin" },
        { id: "first-order", title: "First Purchase", note: "Place your first order", icon: "box" },
        { id: "first-voucher", title: "Voucher Hunter", note: "Redeem your first voucher", icon: "ticket" }
    ];
};
CartCade.recordAction = function (action, details) {
    var info = details || {};
    var progress = CartCade.getProgress();
    var mission = progress.mission;
    var xpEarned = 0;
    var stats = progress.stats;
    if (action === "view") {
        stats.productViews += 1;
        if (info.productId !== undefined && mission.viewedProducts.indexOf(String(info.productId)) === -1) {
            mission.viewedProducts.push(String(info.productId));
            xpEarned = 5;
        }
    }
    else if (action === "cart") {
        stats.cartAdds += 1;
        mission.cartAdds += 1;
        xpEarned = 10;
    }
    else if (action === "game") {
        stats.gameSessions += 1;
        mission.gamesPlayed += 1;
        stats.coinsEarned += Math.max(0, Number(info.coins) || 0);
        xpEarned = 20;
    }
    else if (action === "purchase") {
        stats.purchases += 1;
        mission.ordersPlaced += 1;
        xpEarned = 50;
    }
    else if (action === "voucher") {
        stats.vouchers += 1;
        xpEarned = 10;
    }
    progress.xp = Math.max(0, Number(progress.xp) || 0) + xpEarned;
    var earned = function (id) { if (progress.achievements.indexOf(id) === -1)
        progress.achievements.push(id); };
    if (stats.productViews > 0)
        earned("first-view");
    if (stats.cartAdds > 0)
        earned("first-cart");
    if (stats.gameSessions > 0)
        earned("first-game");
    if (stats.coinsEarned >= 100)
        earned("coin-100");
    if (stats.purchases > 0)
        earned("first-order");
    if (stats.vouchers > 0)
        earned("first-voucher");
    var missions = [
        { id: "browse", done: mission.viewedProducts.length >= 3, reward: 15 },
        { id: "cart", done: mission.cartAdds >= 1, reward: 20 },
        { id: "game", done: mission.gamesPlayed >= 1, reward: 25 },
        { id: "order", done: mission.ordersPlaced >= 1, reward: 50 }
    ];
    missions.forEach(function (item) {
        if (item.done && mission.claimed.indexOf(item.id) === -1) {
            mission.claimed.push(item.id);
            progress.xp += item.reward;
        }
    });
    CartCade.saveProgress(progress);
    return { xpEarned: xpEarned, progress: progress };
};
CartCade.getProductReviews = function (productId) {
    try {
        var all = JSON.parse(localStorage.getItem("cartcade_product_reviews") || "{}");
        return Array.isArray(all[String(productId)]) ? all[String(productId)] : [];
    }
    catch (error) {
        return [];
    }
};
CartCade.canReviewProduct = function (productId) {
    var user = CartCade.getCurrentUser();
    if (!user)
        return false;
    return CartCade.getOrders().some(function (order) {
        return String(order.userId) === String(user.id) && String(order.deliveryStatus || order.status || "Processing") !== "Cancelled" && (order.items || []).some(function (item) { return String(item.productId) === String(productId); });
    });
};
CartCade.saveProductReview = function (productId, rating, comment) {
    var user = CartCade.getCurrentUser();
    var safeRating = Math.max(1, Math.min(5, Math.floor(Number(rating) || 0)));
    var text = String(comment || "").trim().slice(0, 300);
    if (!user || !CartCade.canReviewProduct(productId) || !safeRating || text.length < 3)
        return false;
    var all;
    try {
        all = JSON.parse(localStorage.getItem("cartcade_product_reviews") || "{}");
    }
    catch (error) {
        all = {};
    }
    if (!all || typeof all !== "object")
        all = {};
    var reviews = Array.isArray(all[String(productId)]) ? all[String(productId)] : [];
    var existing = reviews.findIndex(function (review) { return String(review.userId) === String(user.id); });
    var review = { userId: user.id, username: user.username, rating: safeRating, comment: text, date: new Date().toISOString() };
    if (existing >= 0)
        reviews[existing] = review;
    else
        reviews.unshift(review);
    all[String(productId)] = reviews.slice(0, 100);
    try {
        localStorage.setItem("cartcade_product_reviews", JSON.stringify(all));
        return true;
    }
    catch (error) {
        return false;
    }
};
