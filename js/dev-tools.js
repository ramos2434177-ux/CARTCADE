// CARTCADE DEVELOPER TOOLS
// Open with Alt + Shift + D. This is a local prototype utility, not a secure admin feature.
(function () {
    "use strict";
    var panel = null;
    var backdrop = null;
    var isUnlocked = false;
    // Browser-side demo gate only; database-backed authentication must be server-side.
    var DEV_TOOLS_PASSWORD = "cartcade-admin";
    function readJson(key, fallback) {
        try {
            var value = localStorage.getItem(key);
            return value === null ? fallback : JSON.parse(value);
        }
        catch (error) {
            return fallback;
        }
    }
    function getCurrentUser() {
        if (window.CartCade && typeof CartCade.getCurrentUser === "function") {
            return CartCade.getCurrentUser();
        }
        var sessionId = localStorage.getItem("cartcade_session");
        if (sessionId === null) {
            return null;
        }
        var users = readJson("cartcade_users", []);
        if (!Array.isArray(users)) {
            return null;
        }
        for (var i = 0; i < users.length; i++) {
            if (String(users[i].id) === sessionId) {
                return users[i];
            }
        }
        return null;
    }
    function getCurrentVoucherKey(user) {
        return user ? "cartcade_vouchers_user_" + user.id : "cartcade_guest_vouchers";
    }
    function getCurrentAppliedVoucherKey(user) {
        return user ? "cartcade_applied_voucher_user_" + user.id : "cartcade_guest_applied_voucher";
    }
    function getCoinBalance(user) {
        if (window.CartCade && typeof CartCade.getCoinBalance === "function") {
            return CartCade.getCoinBalance();
        }
        if (user) {
            return Math.max(0, Number(user.coins) || 0);
        }
        return Math.max(0, Number(localStorage.getItem("shoprpgCoins")) || 0);
    }
    function addCoins(amount) {
        if (!Number.isInteger(amount) || amount < 1 || amount > 100000) {
            showNotice("Enter a whole number from 1 to 100,000.", true);
            return;
        }
        var user = getCurrentUser();
        if (window.CartCade && typeof CartCade.addCoins === "function") {
            CartCade.addCoins(amount);
        }
        else if (user) {
            var users = readJson("cartcade_users", []);
            if (!Array.isArray(users)) {
                users = [];
            }
            var updated = false;
            for (var i = 0; i < users.length; i++) {
                if (String(users[i].id) === String(user.id)) {
                    users[i].coins = Math.max(0, Number(users[i].coins) || 0) + amount;
                    updated = true;
                    break;
                }
            }
            if (!updated) {
                showNotice("The signed-in account could not be found. Please log in again.", true);
                return;
            }
            localStorage.setItem("cartcade_users", JSON.stringify(users));
        }
        else {
            var guestCoins = Math.max(0, Number(localStorage.getItem("shoprpgCoins")) || 0);
            localStorage.setItem("shoprpgCoins", String(guestCoins + amount));
        }
        updateStatus();
        updateVisibleCoinBalances();
        showNotice("Added " + amount.toLocaleString() + " Shop Coins to " + (user ? user.username : "the guest balance") + ".", false);
    }
    function getCartItemCount() {
        var cart = readJson("cartcade_cart", []);
        if (!Array.isArray(cart)) {
            return 0;
        }
        return cart.reduce(function (total, item) {
            return total + Math.max(0, Number(item.qty) || 0);
        }, 0);
    }
    function getVoucherCount(user) {
        var vouchers = readJson(getCurrentVoucherKey(user), []);
        return Array.isArray(vouchers) ? vouchers.length : 0;
    }
    function updateVisibleCoinBalances() {
        var user = getCurrentUser();
        var balance = getCoinBalance(user);
        document.querySelectorAll("[data-shop-coin-balance], #coinBalance").forEach(function (element) {
            element.textContent = balance.toLocaleString();
        });
        document.querySelectorAll(".redeem-button").forEach(function (button) {
            var cost = Number(button.dataset.cost) || 0;
            button.disabled = balance < cost;
        });
    }
    function updateStatus() {
        if (!panel) {
            return;
        }
        var user = getCurrentUser();
        var accountLabel = panel.querySelector("#cc-dev-account");
        accountLabel.textContent = user ? user.username + " (signed in)" : "Guest (not signed in)";
        panel.querySelector("#cc-dev-coins").textContent = getCoinBalance(user).toLocaleString();
        panel.querySelector("#cc-dev-cart").textContent = String(getCartItemCount());
        panel.querySelector("#cc-dev-vouchers").textContent = String(getVoucherCount(user));
        panel.querySelector("#cc-dev-accounts").textContent = String((readJson("cartcade_users", []) || []).length || 0);
    }
    function closePanel() {
        if (backdrop) {
            backdrop.hidden = true;
            isUnlocked = false;
            var auth = panel.querySelector("[data-cc-dev-auth]");
            var workspace = panel.querySelector("[data-cc-dev-workspace]");
            var passwordInput = panel.querySelector("#cc-dev-password");
            if (auth) {
                auth.hidden = false;
            }
            if (workspace) {
                workspace.hidden = true;
            }
            if (passwordInput) {
                passwordInput.value = "";
            }
        }
    }
    function openPanel() {
        if (!panel) {
            createPanel();
        }
        backdrop.hidden = false;
        if (isUnlocked) {
            updateStatus();
            panel.querySelector("[data-cc-dev-close]").focus();
        }
        else {
            panel.querySelector("#cc-dev-password").focus();
        }
    }
    function unlockDeveloperTools(event) {
        event.preventDefault();
        var passwordInput = panel.querySelector("#cc-dev-password");
        var errorMessage = panel.querySelector("[data-cc-dev-auth-error]");
        if (passwordInput.value === DEV_TOOLS_PASSWORD) {
            isUnlocked = true;
            panel.querySelector("[data-cc-dev-auth]").hidden = true;
            panel.querySelector("[data-cc-dev-workspace]").hidden = false;
            passwordInput.value = "";
            errorMessage.hidden = true;
            updateStatus();
            panel.querySelector("[data-cc-dev-close]").focus();
            return;
        }
        errorMessage.hidden = false;
        passwordInput.value = "";
        passwordInput.focus();
    }
    function showNotice(message, isError) {
        var notice = panel.querySelector("#cc-dev-notice");
        notice.textContent = message;
        notice.classList.toggle("cc-dev-error", Boolean(isError));
        notice.hidden = false;
    }
    function resetCurrentRewards() {
        var user = getCurrentUser();
        if (user) {
            var users = readJson("cartcade_users", []);
            if (!Array.isArray(users)) {
                users = [];
            }
            for (var i = 0; i < users.length; i++) {
                if (String(users[i].id) === String(user.id)) {
                    users[i].coins = 0;
                }
            }
            localStorage.setItem("cartcade_users", JSON.stringify(users));
        }
        else {
            localStorage.setItem("shoprpgCoins", "0");
        }
        localStorage.removeItem("shoprpgRewardHistory");
        localStorage.removeItem(getCurrentVoucherKey(user));
        localStorage.removeItem(getCurrentAppliedVoucherKey(user));
    }
    function clearCart() {
        var user = getCurrentUser();
        localStorage.removeItem("cartcade_cart");
        localStorage.removeItem(getCurrentAppliedVoucherKey(user));
    }
    function fullReset() {
        var keysToRemove = [];
        for (var i = 0; i < localStorage.length; i++) {
            var key = localStorage.key(i);
            if (key && (key.indexOf("cartcade_") === 0 || key === "shoprpgCoins" || key === "shoprpgRewardHistory")) {
                keysToRemove.push(key);
            }
        }
        keysToRemove.forEach(function (key) {
            localStorage.removeItem(key);
        });
        var sessionKeysToRemove = [];
        for (var j = 0; j < sessionStorage.length; j++) {
            var sessionKey = sessionStorage.key(j);
            if (sessionKey && sessionKey.indexOf("cartcade_") === 0) {
                sessionKeysToRemove.push(sessionKey);
            }
        }
        sessionKeysToRemove.forEach(function (key) {
            sessionStorage.removeItem(key);
        });
    }
    async function handleAction(action) {
        if (!isUnlocked) {
            return;
        }
        if (action === "add-50") {
            addCoins(50);
            return;
        }
        if (action === "add-100") {
            addCoins(100);
            return;
        }
        if (action === "add-500") {
            addCoins(500);
            return;
        }
        if (action === "add-custom") {
            var amountInput = panel.querySelector("#cc-dev-custom-coins");
            var customAmount = Number(amountInput.value);
            if (amountInput.value.trim() === "" || !Number.isInteger(customAmount)) {
                showNotice("Enter a whole number of Shop Coins.", true);
                amountInput.focus();
                return;
            }
            addCoins(customAmount);
            if (customAmount >= 1 && customAmount <= 100000) {
                amountInput.value = "";
            }
            return;
        }
        if (action === "logout") {
            if (!getCurrentUser()) {
                showNotice("There is no signed-in account to log out.", true);
                return;
            }
            if (!window.confirm("Log out of the current Cartcade account? Your account, coins, cart, and vouchers will be kept.")) {
                return;
            }
            if (window.CartCade && typeof CartCade.logout === "function") {
                await CartCade.logout();
            }
            else {
                localStorage.removeItem("cartcade_session");
            }
            window.location.reload();
            return;
        }
        if (action === "reset-rewards") {
            if (!window.confirm("Reset the current user's Shop Coins, game history, and redeemed vouchers? Your account and cart will be kept.")) {
                return;
            }
            resetCurrentRewards();
            showNotice("Shop Coins, game history, and current vouchers have been reset. Reloading the page.", false);
            window.setTimeout(function () {
                window.location.reload();
            }, 500);
            return;
        }
        if (action === "clear-cart") {
            if (!window.confirm("Clear the current shopping cart and remove its applied voucher? Account and reward data will be kept.")) {
                return;
            }
            clearCart();
            showNotice("Shopping cart and applied voucher cleared. Reloading the page.", false);
            window.setTimeout(function () {
                window.location.reload();
            }, 500);
            return;
        }
        if (action === "full-reset") {
            var firstConfirm = window.confirm("FULL RESET: This will delete all Cartcade demo accounts, login sessions, coins, vouchers, cart items, and orders saved in this browser. This cannot be undone. Continue?");
            if (!firstConfirm) {
                return;
            }
            var secondConfirm = window.confirm("Are you sure? All locally saved Cartcade data in this browser will be erased.");
            if (!secondConfirm) {
                return;
            }
            fullReset();
            showNotice("All Cartcade demo data has been cleared. Reloading the current page.", false);
            window.setTimeout(function () {
                window.location.reload();
            }, 500);
        }
    }
    function createPanel() {
        backdrop = document.createElement("div");
        backdrop.className = "cc-dev-backdrop";
        backdrop.hidden = true;
        backdrop.innerHTML = [
            '<section class="cc-dev-panel" role="dialog" aria-modal="true" aria-label="Developer tools access">',
            '  <div class="cc-dev-auth" data-cc-dev-auth>',
            '    <div class="cc-dev-auth-mark" aria-hidden="true"></div>',
            '    <p class="cc-dev-eyebrow">CARTCADE PROTOTYPE</p>',
            '    <h2>Developer Tools</h2>',
            '    <p class="cc-dev-auth-copy">Enter the developer password to open the local testing controls.</p>',
            '    <form class="cc-dev-auth-form" data-cc-dev-auth-form>',
            '      <label for="cc-dev-password">DEVELOPER PASSWORD</label>',
            '      <input id="cc-dev-password" type="password" autocomplete="current-password" placeholder="Enter password" required>',
            '      <button type="submit">UNLOCK TOOLS</button>',
            '    </form>',
            '    <p class="cc-dev-auth-error" data-cc-dev-auth-error role="alert" hidden>Incorrect password. Please try again.</p>',
            '    <p class="cc-dev-auth-hint">Access is locked again when the panel is closed.</p>',
            '  </div>',
            '  <div class="cc-dev-workspace" data-cc-dev-workspace hidden>',
            '    <header class="cc-dev-header">',
            '      <div><p class="cc-dev-eyebrow">CARTCADE PROTOTYPE</p><h2 id="cc-dev-title">Developer Tools</h2></div>',
            '      <button type="button" class="cc-dev-close" data-cc-dev-close aria-label="Close developer tools">×</button>',
            '    </header>',
            '    <p class="cc-dev-intro">Local testing controls. These actions affect data saved in this browser only.</p>',
            '    <div class="cc-dev-shortcut">OPEN PANEL <kbd>ALT</kbd> + <kbd>SHIFT</kbd> + <kbd>D</kbd> <span>·</span> CLOSE <kbd>ESC</kbd></div>',
            '    <div class="cc-dev-stats">',
            '      <div><span>ACCOUNT</span><strong id="cc-dev-account">Guest</strong></div>',
            '      <div><span>SHOP COINS</span><strong id="cc-dev-coins">0</strong></div>',
            '      <div><span>CART ITEMS</span><strong id="cc-dev-cart">0</strong></div>',
            '      <div><span>OWNED VOUCHERS</span><strong id="cc-dev-vouchers">0</strong></div>',
            '      <div><span>SAVED ACCOUNTS</span><strong id="cc-dev-accounts">0</strong></div>',
            '    </div>',
            '    <section class="cc-dev-coin-tools" aria-labelledby="cc-dev-coin-heading">',
            '      <h3 id="cc-dev-coin-heading">Add Shop Coins</h3>',
            '      <p>Give yourself coins for demonstrations without playing the game.</p>',
            '      <div class="cc-dev-coin-presets">',
            '        <button type="button" data-cc-dev-action="add-50">+50</button>',
            '        <button type="button" data-cc-dev-action="add-100">+100</button>',
            '        <button type="button" data-cc-dev-action="add-500">+500</button>',
            '      </div>',
            '      <div class="cc-dev-custom-row">',
            '        <label for="cc-dev-custom-coins">Custom amount</label>',
            '        <input id="cc-dev-custom-coins" type="number" min="1" max="100000" step="1" inputmode="numeric" placeholder="Enter coins">',
            '        <button type="button" data-cc-dev-action="add-custom">Add</button>',
            '      </div>',
            '      <small>Credits the currently signed-in account, or the guest balance when signed out. Maximum: 100,000 per entry.</small>',
            '    </section>',
            '    <div class="cc-dev-actions">',
            '      <button type="button" data-cc-dev-action="logout" class="cc-dev-action"><strong>Log Out</strong><span>End the current login session. Keep saved data.</span></button>',
            '      <button type="button" data-cc-dev-action="reset-rewards" class="cc-dev-action"><strong>Reset Shop Coins &amp; Rewards</strong><span>Set current balance to zero and clear game history and owned vouchers.</span></button>',
            '      <button type="button" data-cc-dev-action="clear-cart" class="cc-dev-action"><strong>Clear Shopping Cart</strong><span>Remove cart items and the currently applied voucher.</span></button>',
            '      <button type="button" data-cc-dev-action="full-reset" class="cc-dev-action cc-dev-danger"><strong>Full Website Reset</strong><span>Delete all Cartcade accounts and demo data saved in this browser.</span></button>',
            '    </div>',
            '    <p id="cc-dev-notice" class="cc-dev-notice" role="status" hidden></p>',
            '    <footer class="cc-dev-footer">For local prototype testing only. This browser-only password gate is not server security.</footer>',
            '  </div>',
            '</section>'
        ].join("");
        document.body.appendChild(backdrop);
        panel = backdrop.querySelector(".cc-dev-panel");
        panel.querySelector("[data-cc-dev-auth-form]").addEventListener("submit", unlockDeveloperTools);
        backdrop.addEventListener("click", function (event) {
            if (event.target === backdrop || event.target.hasAttribute("data-cc-dev-close")) {
                closePanel();
            }
        });
        panel.addEventListener("click", async function (event) {
            var button = event.target.closest("[data-cc-dev-action]");
            if (button) {
                await handleAction(button.dataset.ccDevAction);
            }
        });
    }
    document.addEventListener("keydown", function (event) {
        if (event.altKey && event.shiftKey && event.key.toLowerCase() === "d") {
            event.preventDefault();
            if (backdrop && !backdrop.hidden) {
                closePanel();
            }
            else {
                openPanel();
            }
            return;
        }
        if (event.key === "Escape" && backdrop && !backdrop.hidden) {
            closePanel();
        }
    });
})();
