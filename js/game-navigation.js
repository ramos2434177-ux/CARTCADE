/* Keeps the Shop Coins amount in each game's top navigation synchronized. */
(function () {
    "use strict";
    function updateNavigationBalance() {
        var elements = document.querySelectorAll("[data-shop-coin-balance]");
        if (!elements.length)
            return;
        var balance = 0;
        try {
            if (window.CartCade && typeof window.CartCade.getCoinBalance === "function") {
                balance = window.CartCade.getCoinBalance();
            }
            else {
                balance = Number(localStorage.getItem("shoprpgCoins")) || 0;
            }
        }
        catch (error) {
            console.error("Unable to update the Shop Coins navigation balance:", error);
        }
        elements.forEach(function (element) {
            element.textContent = Math.max(0, Math.floor(Number(balance) || 0)).toLocaleString("en-PH");
        });
    }
    updateNavigationBalance();
    window.addEventListener("cartcade:coins-updated", updateNavigationBalance);
    window.addEventListener("storage", function (event) {
        if (!event.key || event.key === "shoprpgCoins" || event.key === "cartcade_users" || event.key === "cartcade_session") {
            updateNavigationBalance();
        }
    });
})();
