/* Shared Cartcade pause menu for every mini-game. */
(function () {
    "use strict";
    let game = null;
    let paused = false;
    let previousFocus = null;
    const style = document.createElement("style");
    style.textContent = `
      .cartcade-pause-overlay{position:fixed;inset:0;z-index:3000;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(8,4,18,.84);backdrop-filter:blur(5px)}
      .cartcade-pause-overlay.open{display:flex}
      .cartcade-pause-card{width:min(430px,100%);max-height:calc(100dvh - 36px);overflow-y:auto;padding:28px;background:#211238;border:3px solid #ffd447;box-shadow:8px 8px 0 #080411;color:#fff;text-align:center}
      .cartcade-pause-card h2{margin:0 0 10px;color:#ffdc72;font:16px/1.8 'Press Start 2P',monospace}
      .cartcade-pause-card p{margin:0 0 20px;color:#d6c9e8}
      .cartcade-pause-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .cartcade-pause-actions button{min-height:44px;padding:10px 8px;border:2px solid #8052a8;background:#382052;color:#fff;font:700 13px 'Pixelify Sans',sans-serif;cursor:pointer;box-shadow:3px 3px 0 #090411}
      .cartcade-pause-actions button:hover,.cartcade-pause-actions button:focus-visible{background:#a52f83;border-color:#ffd447;outline:0}
      .cartcade-pause-actions .pause-primary{background:#75501b;border-color:#ffd447}
      .cartcade-pause-actions .pause-wide{grid-column:1/-1}
      .cartcade-pause-settings{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;padding-top:14px;border-top:1px solid #5c4372}
      .cartcade-pause-settings-label{grid-column:1/-1;color:#d6c9e8;font:8px 'Press Start 2P',monospace;text-align:left}
      .cartcade-pause-settings button{min-height:40px;padding:8px;border:2px solid #8052a8;background:#2c1942;color:#fff;font:700 12px 'Pixelify Sans',sans-serif;cursor:pointer;box-shadow:3px 3px 0 #090411}
      .cartcade-pause-settings button:hover,.cartcade-pause-settings button:focus-visible{background:#a52f83;border-color:#ffd447;outline:0}
      .cartcade-pause-settings button.is-off{color:#c4b5d9;background:#21113f;border-color:#625078}
      .cartcade-esc-hint{position:fixed;left:14px;bottom:18px;z-index:1450;padding:7px 10px;background:rgba(28,12,48,.88);border:2px solid #6d28d9;color:#d9c8ec;font:7px/1.5 'Press Start 2P',monospace;pointer-events:none}
      .cartcade-event-banner{position:fixed;top:18%;left:50%;z-index:1800;transform:translate(-50%,-10px);padding:12px 18px;background:#311447;border:3px solid #ffd447;box-shadow:5px 5px 0 #080411;color:#ffe17a;text-align:center;font:10px/1.8 'Press Start 2P',monospace;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s}
      .cartcade-event-banner.show{opacity:1;transform:translate(-50%,0)}
      @media(max-width:480px){.cartcade-pause-card{padding:22px 16px}.cartcade-pause-card h2{font-size:13px}.cartcade-event-banner{width:calc(100% - 30px);font-size:8px}}
    `;
    document.head.appendChild(style);
    const overlay = document.createElement("div");
    overlay.className = "cartcade-pause-overlay";
    overlay.innerHTML = `<section class="cartcade-pause-card" role="dialog" aria-modal="true" aria-labelledby="cartcadePauseTitle"><h2 id="cartcadePauseTitle">GAME PAUSED</h2><p>Your current round is on hold.</p><div class="cartcade-pause-actions"><button type="button" class="pause-primary" data-action="resume">RESUME</button><button type="button" data-action="restart">RESTART</button><button type="button" data-action="menu">MAIN MENU</button><button type="button" data-action="rewards">REWARDS</button></div><div class="cartcade-pause-settings"><span class="cartcade-pause-settings-label">AUDIO SETTINGS</span><button type="button" data-action="music" aria-pressed="true">MUSIC: ON</button><button type="button" data-action="sfx" aria-pressed="true">SFX: ON</button></div></section>`;
    document.body.appendChild(overlay);
    const escHint = document.createElement("div");
    escHint.className = "cartcade-esc-hint";
    escHint.textContent = "ESC TO PAUSE";
    document.body.appendChild(escHint);
    const banner = document.createElement("div");
    banner.className = "cartcade-event-banner";
    banner.setAttribute("role", "status");
    banner.setAttribute("aria-live", "polite");
    document.body.appendChild(banner);
    let bannerTimer = null;
    function updateAudioControls() {
        const audio = window.CartcadeAudio;
        const musicButton = overlay.querySelector('[data-action="music"]');
        const sfxButton = overlay.querySelector('[data-action="sfx"]');
        if (!audio || !musicButton || !sfxButton)
            return;
        const musicOn = audio.isMusicEnabled();
        const sfxOn = audio.isEffectsEnabled();
        musicButton.textContent = "MUSIC: " + (musicOn ? "ON" : "OFF");
        sfxButton.textContent = "SFX: " + (sfxOn ? "ON" : "OFF");
        musicButton.setAttribute("aria-pressed", musicOn ? "true" : "false");
        sfxButton.setAttribute("aria-pressed", sfxOn ? "true" : "false");
        musicButton.classList.toggle("is-off", !musicOn);
        sfxButton.classList.toggle("is-off", !sfxOn);
    }
    function showPause() {
        if (!game || paused || !game.isActive())
            return;
        updateAudioControls();
        paused = true;
        previousFocus = document.activeElement;
        game.pause();
        if (window.CartcadeAudio)
            window.CartcadeAudio.stopMusic();
        overlay.classList.add("open");
        overlay.querySelector('[data-action="resume"]').focus();
    }
    function hidePause() {
        if (!paused)
            return;
        paused = false;
        overlay.classList.remove("open");
        if (game)
            game.resume();
        if (window.CartcadeAudio)
            window.CartcadeAudio.startMusic();
        if (previousFocus && previousFocus.focus)
            previousFocus.focus();
    }
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && !event.repeat) {
            if (paused) {
                event.preventDefault();
                hidePause();
            }
            else if (game && game.isActive()) {
                event.preventDefault();
                showPause();
            }
        }
        if (paused && event.key === "Tab") {
            const controls = Array.from(overlay.querySelectorAll("button"));
            const first = controls[0], last = controls[controls.length - 1];
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    });
    overlay.addEventListener("click", function (event) {
        const button = event.target.closest("button[data-action]");
        if (!button)
            return;
        const action = button.dataset.action;
        if (action === "resume")
            hidePause();
        if (action === "restart" && game) {
            paused = false;
            overlay.classList.remove("open");
            game.restart();
        }
        if (action === "menu" && game)
            game.mainMenu();
        if (action === "rewards")
            window.location.href = "rewards.html";
        if (action === "music" && window.CartcadeAudio) {
            window.CartcadeAudio.toggleMusic();
            updateAudioControls();
        }
        if (action === "sfx" && window.CartcadeAudio) {
            window.CartcadeAudio.toggleEffects();
            updateAudioControls();
        }
    });
    window.CartcadePause = {
        register: function (controls) { game = controls; },
        isPaused: function () { return paused; },
        updateAudioControls: updateAudioControls,
        close: function () { hidePause(); }
    };
    window.CartcadeGameEvent = function (message) {
        banner.textContent = message;
        banner.classList.add("show");
        clearTimeout(bannerTimer);
        bannerTimer = setTimeout(function () { banner.classList.remove("show"); }, 2300);
    };
})();
