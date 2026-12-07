// CARTCADE - updates the shared Shop Coin balance shown on selected pages.
// storage.js must load before this file.
document.addEventListener("DOMContentLoaded", function () {
    var balanceElements = document.querySelectorAll("[data-shop-coin-balance]");
    if (balanceElements.length === 0) {
        return;
    }
    var totalCoins = 0;
    try {
        if (window.CartCade && typeof CartCade.getCoinBalance === "function") {
            totalCoins = CartCade.getCoinBalance();
        }
        else {
            totalCoins = Number(localStorage.getItem("shoprpgCoins")) || 0;
        }
    }
    catch (error) {
        console.error("Unable to load the Shop Coin balance:", error);
    }
    balanceElements.forEach(function (element) {
        element.textContent = Math.max(0, totalCoins).toLocaleString();
    });
});
