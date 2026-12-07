// ==========================================
// CARTCADE - REWARDS PAGE
// ==========================================
const coinBalance = document.getElementById("coinBalance");
const historyList = document.getElementById("historyList");
const historyCount = document.getElementById("historyCount");
const voucherList = document.getElementById("voucherList");
const voucherCount = document.getElementById("voucherCount");
const redemptionMessage = document.getElementById("redemptionMessage");
function getCurrentBalance() {
    return CartCade.getCoinBalance();
}
function getRewardHistory() {
    return CartCade.getRewardHistory();
}
function getVouchers() {
    return CartCade.getVouchers();
}
function displayBalance() {
    const totalCoins = getCurrentBalance();
    coinBalance.textContent = totalCoins.toLocaleString();
    document.querySelectorAll(".redeem-button").forEach(function (button) {
        const cost = Number(button.dataset.cost) || 0;
        button.disabled = totalCoins < cost;
    });
}
function formatDate(dateValue) {
    const date = new Date(dateValue);
    if (Number.isNaN(date.getTime())) {
        return "Unknown date";
    }
    return date.toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}
function displayHistory() {
    const history = getRewardHistory();
    historyList.replaceChildren();
    historyCount.textContent = history.length + (history.length === 1 ? " RECORD" : " RECORDS");
    if (history.length === 0) {
        const emptyMessage = document.createElement("div");
        emptyMessage.className = "empty-history";
        const star = document.createElement("span");
        star.textContent = "★";
        const title = document.createElement("p");
        title.textContent = "NO REWARDS YET";
        const description = document.createElement("small");
        description.textContent = "Play any available mini-game to collect your first Shop Coins.";
        emptyMessage.append(star, title, description);
        historyList.appendChild(emptyMessage);
        return;
    }
    history.forEach(function (record) {
        const row = document.createElement("div");
        row.className = "history-row";
        const activity = document.createElement("span");
        activity.className = "history-activity";
        activity.textContent = record.activity || record.game || "MINI-GAME";
        if (record.description) {
            activity.textContent += " · " + record.description;
        }
        const date = document.createElement("span");
        date.className = "history-date";
        date.textContent = formatDate(record.date);
        const coins = document.createElement("span");
        const isSpent = record.type === "spent";
        coins.className = "history-coins" + (isSpent ? " history-coins-spent" : "");
        const amount = Math.max(0, Number(record.coins) || 0);
        coins.textContent = (isSpent ? "−" : "+") + amount;
        row.append(activity, date, coins);
        historyList.appendChild(row);
    });
}
function displayVouchers() {
    const vouchers = getVouchers();
    voucherList.replaceChildren();
    const availableCount = vouchers.filter(function (voucher) { return !voucher.usedAt; }).length;
    voucherCount.textContent = availableCount + " AVAILABLE";
    if (vouchers.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-vouchers";
        empty.textContent = "You have not redeemed a voucher yet.";
        voucherList.appendChild(empty);
        return;
    }
    vouchers.forEach(function (voucher) {
        const card = document.createElement("article");
        card.className = "owned-voucher" + (voucher.usedAt ? " owned-voucher-used" : "");
        const title = document.createElement("strong");
        title.textContent = Number(voucher.discount) + "% OFF";
        const code = document.createElement("code");
        code.textContent = voucher.code;
        const date = document.createElement("span");
        date.textContent = "Redeemed " + formatDate(voucher.redeemedAt);
        const status = document.createElement("span");
        status.className = "voucher-status";
        status.textContent = voucher.usedAt ? "USED" : "AVAILABLE";
        card.append(title, code, date, status);
        voucherList.appendChild(card);
    });
}
function showRedemptionMessage(message, isError) {
    redemptionMessage.textContent = message;
    redemptionMessage.classList.toggle("error", Boolean(isError));
}
async function createVoucher(discount, cost) {
    const safeDiscount = Math.min(100, Math.max(0, Math.floor(Number(discount) || 0)));
    const safeCost = Math.max(0, Math.floor(Number(cost) || 0));
    if (safeDiscount <= 0 || safeCost <= 0) {
        showRedemptionMessage("This voucher cannot be redeemed.", true);
        return;
    }
    if (getCurrentBalance() < safeCost) {
        showRedemptionMessage("You do not have enough Shop Coins for this voucher.", true);
        return;
    }
    if (window.CartCadeCloudData && CartCadeCloudData.isSignedIn()) {
        showRedemptionMessage("Redeeming voucher...", false);
        try {
            const voucher = await CartCadeCloudData.redeemVoucher(safeDiscount, safeCost);
            if (typeof CartCade.recordAction === "function") CartCade.recordAction("voucher", { code: voucher.code });
            showRedemptionMessage("Voucher created: " + voucher.code + ". " + safeCost + " Shop Coins were deducted.", false);
            initializeRewards();
        } catch (error) {
            showRedemptionMessage(error && error.message ? error.message : "We could not redeem this voucher.", true);
        }
        return;
    }

    const vouchers = getVouchers();
    let code;
    do {
        code = "CART" + safeDiscount + "-" + Date.now().toString(36).toUpperCase() +
            Math.random().toString(36).slice(2, 6).toUpperCase();
    } while (vouchers.some(function (voucher) { return voucher.code === code; }));
    const voucher = {
        code: code,
        discount: safeDiscount,
        cost: safeCost,
        redeemedAt: new Date().toISOString(),
        usedAt: null
    };
    // Save the voucher first. If saving fails, no coins are deducted.
    const updatedVouchers = [voucher].concat(vouchers);
    if (!CartCade.saveVouchers(updatedVouchers)) {
        showRedemptionMessage("We could not save your voucher. No Shop Coins were deducted.", true);
        return;
    }
    const spent = CartCade.spendCoins(safeCost, {
        activity: "VOUCHER REDEMPTION",
        game: "REWARDS",
        description: safeDiscount + "% OFF voucher"
    });
    if (!spent) {
        CartCade.saveVouchers(vouchers);
        showRedemptionMessage("You do not have enough Shop Coins for this voucher.", true);
        return;
    }
    showRedemptionMessage("Voucher created: " + code + ". " + safeCost + " Shop Coins were deducted.", false);
    initializeRewards();
}
function createAchievementIcon(iconName) {
    const paths = {
        search: ["M10.5 3.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14", "m16 16 5 5"],
        cart: ["M3 4h2l2.1 11.2h11.7L21 8H6", "M8 18h10", "M9 21h.01", "M18 21h.01"],
        arcade: ["M7 7h10a4 4 0 0 1 3.8 5l-1.1 4a2 2 0 0 1-3.3 1l-2.2-2H9l-2.2 2a2 2 0 0 1-3.3-1l-1.1-4A4 4 0 0 1 7 7Z", "M8 10v4", "M6 12h4", "M16 10h.01", "M18 13h.01"],
        coin: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M15 8.5c-.7-.8-1.6-1.2-3-1.2-1.6 0-2.6.8-2.6 2s.9 1.8 2.6 2.2 2.6 1 2.6 2.2-1 2-2.7 2c-1.2 0-2.3-.5-3-1.4", "M12 5.5v13"],
        box: ["m12 3 8 4.2v9.5L12 21l-8-4.3V7.2L12 3Z", "m4 7.2 8 4.3 8-4.3", "M12 11.5V21"],
        ticket: ["M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V6Z", "M12 7v2", "M12 11v2", "M12 15v2"],
        lock: ["M6 10h12v10H6z", "M8.5 10V7a3.5 3.5 0 0 1 7 0v3", "M12 14v2"]
    };
    const wrapper = document.createElement("span");
    wrapper.className = "achievement-icon";
    wrapper.setAttribute("aria-hidden", "true");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("aria-hidden", "true");
    (paths[iconName] || paths.coin).forEach(function (pathData) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", pathData);
        svg.appendChild(path);
    });
    wrapper.appendChild(svg);
    return wrapper;
}

function displayProgression() {
    var progress = CartCade.getProgress();
    var level = CartCade.getLevelInfo(progress.xp);
    var levelName = document.getElementById("player-level-name");
    if (!levelName)
        return;
    levelName.textContent = level.name.toUpperCase();
    document.getElementById("player-xp-total").textContent = progress.xp.toLocaleString() + " XP";
    document.getElementById("player-xp-next").textContent = level.name === "Diamond" ? "MAX LEVEL" : Math.max(0, level.next - progress.xp) + " XP TO NEXT LEVEL";
    document.getElementById("player-xp-fill").style.width = level.progress + "%";
    var achievementGrid = document.getElementById("achievement-grid");
    achievementGrid.replaceChildren();
    CartCade.getAchievementCatalog().forEach(function (achievement) {
        var unlocked = progress.achievements.indexOf(achievement.id) !== -1;
        var card = document.createElement("article");
        card.className = "achievement-card" + (unlocked ? " unlocked" : "");
        var icon = createAchievementIcon(unlocked ? achievement.icon : "lock");
        var title = document.createElement("strong");
        title.textContent = achievement.title;
        var note = document.createElement("small");
        note.textContent = unlocked ? achievement.note + " · UNLOCKED" : achievement.note;
        card.append(icon, title, note);
        achievementGrid.appendChild(card);
    });
    var mission = progress.mission;
    var missions = [
        { id: "browse", title: "Explore 3 different products", current: mission.viewedProducts.length, target: 3, reward: 15 },
        { id: "cart", title: "Add an item to your cart", current: mission.cartAdds, target: 1, reward: 20 },
        { id: "game", title: "Complete a mini-game", current: mission.gamesPlayed, target: 1, reward: 25 },
        { id: "order", title: "Place an order", current: mission.ordersPlaced, target: 1, reward: 50 }
    ];
    var missionList = document.getElementById("daily-mission-list");
    missionList.replaceChildren();
    missions.forEach(function (item) {
        var done = mission.claimed.indexOf(item.id) !== -1;
        var card = document.createElement("article");
        card.className = "mission-card" + (done ? " completed" : "");
        var title = document.createElement("strong");
        title.textContent = item.title;
        var progressText = document.createElement("span");
        progressText.textContent = Math.min(item.current, item.target) + " / " + item.target;
        var reward = document.createElement("small");
        reward.textContent = done ? "COMPLETED · +" + item.reward + " XP" : "+" + item.reward + " XP";
        var bar = document.createElement("div");
        bar.className = "mission-progress";
        var fill = document.createElement("span");
        fill.style.width = Math.min(100, item.current / item.target * 100) + "%";
        bar.appendChild(fill);
        card.append(title, progressText, reward, bar);
        missionList.appendChild(card);
    });
    document.getElementById("mission-reset-label").textContent = "Resets daily";
}
function initializeRewards() {
    displayBalance();
    displayHistory();
    displayVouchers();
    displayProgression();
}
document.querySelectorAll(".redeem-button").forEach(function (button) {
    button.addEventListener("click", function () {
        createVoucher(button.dataset.discount, button.dataset.cost);
    });
});
(async function () {
    if (window.CartCadeCloudData && window.CartCadeCloudData.ready) await window.CartCadeCloudData.ready;
    initializeRewards();
})();
