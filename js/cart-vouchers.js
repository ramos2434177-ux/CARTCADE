// CARTCADE - displays and applies redeemed vouchers on the Shopping Cart page.
// storage.js must load before this file.
(function () {
    "use strict";
    var voucherContainer = document.getElementById("available-vouchers");
    var applyButton = document.getElementById("apply-voucher-btn");
    var message = document.getElementById("voucher-message");
    if (!voucherContainer || !applyButton || !message) {
        return;
    }
    function showMessage(text, isError) {
        message.textContent = text;
        message.classList.toggle("error", Boolean(isError));
    }
    function formatMoney(amount) {
        return "₱" + Math.max(0, Number(amount) || 0).toFixed(2);
    }
    function readMoney(elementId) {
        var element = document.getElementById(elementId);
        if (!element)
            return 0;
        var amount = Number(element.textContent.replace(/[^0-9.-]/g, ""));
        return Number.isFinite(amount) ? amount : 0;
    }
    function renderVouchers() {
        var vouchers = CartCade.getVouchers().filter(function (voucher) {
            return !voucher.usedAt && Number(voucher.discount) > 0;
        });
        var savedApplied = CartCade.getAppliedVoucher();
        var savedCode = savedApplied ? savedApplied.code : null;
        var validSaved = savedCode ? CartCade.getAvailableVoucher(savedCode) : null;
        if (savedCode && !validSaved) {
            CartCade.saveAppliedVoucher(null);
            savedApplied = null;
        }
        voucherContainer.replaceChildren();
        if (vouchers.length === 0) {
            var empty = document.createElement("p");
            empty.className = "voucher-empty-message";
            empty.textContent = "No unused vouchers available. Redeem a voucher on the Rewards page first.";
            voucherContainer.appendChild(empty);
            applyButton.disabled = true;
            return;
        }
        applyButton.disabled = false;
        vouchers.forEach(function (voucher) {
            var label = document.createElement("label");
            label.className = "voucher-card";
            var radio = document.createElement("input");
            radio.type = "radio";
            radio.name = "cartcade-voucher";
            radio.value = voucher.code;
            radio.dataset.discount = String(Number(voucher.discount) || 0);
            radio.checked = Boolean(savedApplied && savedApplied.code === voucher.code);
            radio.setAttribute("aria-label", String(Number(voucher.discount) || 0) + "% discount voucher");
            var title = document.createElement("h4");
            title.textContent = (Number(voucher.discount) || 0) + "% OFF";
            var code = document.createElement("p");
            code.textContent = "Code: " + String(voucher.code || "Unavailable");
            var redeemedDate = document.createElement("p");
            var date = new Date(voucher.redeemedAt);
            redeemedDate.textContent = voucher.redeemedAt && !Number.isNaN(date.getTime())
                ? "Redeemed " + date.toLocaleDateString()
                : "Redeemed voucher";
            label.append(radio, title, code, redeemedDate);
            voucherContainer.appendChild(label);
        });
        if (savedApplied && validSaved) {
            showMessage("Your " + Number(validSaved.discount) + "% voucher is selected.", false);
        }
        else {
            message.textContent = "";
            message.classList.remove("error");
        }
    }
    function applySelectedVoucher() {
        var selected = voucherContainer.querySelector('input[name="cartcade-voucher"]:checked');
        if (!selected) {
            showMessage("Please select a voucher first.", true);
            return;
        }
        var voucher = CartCade.getAvailableVoucher(selected.value);
        if (!voucher) {
            CartCade.saveAppliedVoucher(null);
            renderVouchers();
            showMessage("This voucher is no longer available. Please select another one.", true);
            return;
        }
        var subtotal = readMoney("subtotal");
        if (subtotal <= 0) {
            showMessage("Add products to your cart before applying a voucher.", true);
            return;
        }
        var discountRate = Math.min(100, Math.max(0, Number(voucher.discount) || 0));
        var discountAmount = Math.min(subtotal, subtotal * discountRate / 100);
        var shippingFee = readMoney("shipping-fee");
        var total = Math.max(0, subtotal + shippingFee - discountAmount);
        var appliedVoucher = {
            code: voucher.code,
            discount: discountRate,
            appliedAt: new Date().toISOString()
        };
        if (!CartCade.saveAppliedVoucher(appliedVoucher)) {
            showMessage("We could not apply this voucher. Please try again.", true);
            return;
        }
        var discountElement = document.getElementById("voucher-discount");
        var totalElement = document.getElementById("total-amount");
        if (discountElement)
            discountElement.textContent = formatMoney(discountAmount);
        if (totalElement)
            totalElement.textContent = formatMoney(total);
        showMessage(discountRate + "% voucher applied successfully. Discount: " + formatMoney(discountAmount) + ".", false);
    }
    applyButton.addEventListener("click", applySelectedVoucher);
    renderVouchers();
})();
