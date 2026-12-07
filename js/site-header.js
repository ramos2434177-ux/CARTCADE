(function () {
    "use strict";

    var header = document.querySelector(".site-header");
    if (!header) {
        return;
    }

    var compactThreshold = 36;
    var ticking = false;

    function updateHeader() {
        header.classList.toggle("is-compact", window.scrollY > compactThreshold);
        ticking = false;
    }

    window.addEventListener("scroll", function () {
        if (!ticking) {
            window.requestAnimationFrame(updateHeader);
            ticking = true;
        }
    }, { passive: true });

    updateHeader();
})();
