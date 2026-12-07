/* CARTCADE ORIGINAL ARCADE AUDIO */
(function () {
    "use strict";
    const trackName = document.body.dataset.gameAudioTrack;
    if (!trackName)
        return;
    const audioRoot = "assets/audio/";
    const musicEnabledKey = "cartcadeMusicEnabled";
    const effectsEnabledKey = "cartcadeSfxEnabled";
    const musicVolume = 0.24;
    let musicEnabled = localStorage.getItem(musicEnabledKey) !== "false";
    let effectsEnabled = localStorage.getItem(effectsEnabledKey) !== "false";
    let hasStarted = false;
    let musicActive = false;
    let fadeTimer = null;
    const music = new Audio(audioRoot + trackName + "-theme.wav");
    music.loop = true;
    music.preload = "auto";
    music.volume = musicVolume;
    const effectFiles = {
        coin: "coin.wav", start: "start.wav", jump: "jump.wav", land: "land.wav",
        hit: "hit.wav", wrong: "wrong.wav", success: "success.wav", gameover: "gameover.wav",
        countdown: "countdown.wav", whack: "whack.wav", miss: "miss.wav"
    };
    const effectVolumes = {
        coin: 0.45, start: 0.42, jump: 0.36, land: 0.32,
        hit: 0.48, wrong: 0.42, success: 0.42, gameover: 0.48,
        countdown: 0.32, whack: 0.48, miss: 0.28
    };
    function updateButton(button, label, enabled) {
        button.textContent = label + ": " + (enabled ? "ON" : "OFF");
        button.setAttribute("aria-pressed", enabled ? "true" : "false");
        button.classList.toggle("is-off", !enabled);
    }
    function fadeMusicTo(targetVolume, duration, onComplete) {
        if (fadeTimer !== null) {
            clearInterval(fadeTimer);
            fadeTimer = null;
        }
        const fromVolume = music.volume;
        const start = performance.now();
        fadeTimer = setInterval(function () {
            const progress = Math.min(1, (performance.now() - start) / duration);
            music.volume = fromVolume + (targetVolume - fromVolume) * progress;
            if (progress >= 1) {
                clearInterval(fadeTimer);
                fadeTimer = null;
                music.volume = targetVolume;
                if (typeof onComplete === "function")
                    onComplete();
            }
        }, 25);
    }
    function play(name) {
        if (!effectsEnabled || !effectFiles[name])
            return;
        const sound = new Audio(audioRoot + effectFiles[name]);
        sound.preload = "auto";
        sound.volume = effectVolumes[name] || 0.35;
        sound.play().catch(function () { });
    }
    function startMusic() {
        hasStarted = true;
        musicActive = true;
        if (!musicEnabled)
            return;
        // Do not restart a track that is already playing.
        if (!music.paused) {
            fadeMusicTo(musicVolume, 180);
            return;
        }
        if (music.ended)
            music.currentTime = 0;
        music.volume = 0;
        music.play().then(function () {
            fadeMusicTo(musicVolume, 320);
        }).catch(function () { });
    }
    function stopMusic() {
        musicActive = false;
        // Keep currentTime so resume/restart continues the same music smoothly.
        fadeMusicTo(0, 220, function () { music.pause(); });
    }
    function finishGame() {
        stopMusic();
        play("gameover");
    }
    document.addEventListener("visibilitychange", function () {
        if (document.hidden) {
            music.pause();
        }
        else if (musicActive && hasStarted && musicEnabled) {
            startMusic();
        }
    });
    window.addEventListener("pagehide", function () {
        if (fadeTimer !== null)
            clearInterval(fadeTimer);
        music.pause();
    });
    window.CartcadeAudio = {
        play: play,
        startMusic: startMusic,
        stopMusic: stopMusic,
        finishGame: finishGame,
        isMusicEnabled: function () { return musicEnabled; },
        isEffectsEnabled: function () { return effectsEnabled; },
        toggleMusic: function () {
            musicEnabled = !musicEnabled;
            localStorage.setItem(musicEnabledKey, String(musicEnabled));
            if (musicEnabled) {
                if (!window.CartcadePause || !window.CartcadePause.isPaused())
                    startMusic();
            }
            else {
                stopMusic();
            }
            if (window.CartcadePause && typeof window.CartcadePause.updateAudioControls === "function") {
                window.CartcadePause.updateAudioControls();
            }
        },
        toggleEffects: function () {
            effectsEnabled = !effectsEnabled;
            localStorage.setItem(effectsEnabledKey, String(effectsEnabled));
            if (window.CartcadePause && typeof window.CartcadePause.updateAudioControls === "function") {
                window.CartcadePause.updateAudioControls();
            }
        }
    };
})();
