(function () {
    "use strict";
    // Game Settings
    var GAME_TIME = 30;
    var POINTS_PER_COIN = 7;
    var NUMBER_OF_HOLES = 16;
    var SHOW_TIME = 800;
    var POP_EVERY = 580;
    var SPEED_UP_AT = 10;
    var FAST_SHOW_TIME = 620;
    var FAST_POP_EVERY = 420;
    var PIGGY_CHANCE = 0.28;
    var PIXEL_SIZE = 8;
    var COUNTDOWN_FROM = 3; // seconds counted down before the round starts
    var FIRST_POP_DELAY = 500; // ms of calm before the first Carcaz or Piggy
    var BEST_KEY = "shoprpgWhackBestScore";
    // ---------- PIXEL DRAWING HELPERS ----------
    var ctx = null;
    function pixel(x, y, w, h, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    }
    function prepareCanvas(canvas, artWidth, artHeight, scale) {
        // Changing the canvas size also clears it.
        canvas.width = artWidth * scale;
        canvas.height = artHeight * scale;
        ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.scale(scale, scale);
    }
    // ---------- CARCAZ'S SHAPE ----------
    var CARCAZ_SHAPE = [
        [2, 0, 1], [10, 0, 1],
        [3, 1, 1], [9, 1, 1],
        [2, 2, 9],
        [1, 3, 11],
        [0, 4, 13], [0, 5, 13], [0, 6, 13],
        [0, 7, 1], [2, 7, 9], [12, 7, 1],
        [0, 8, 1], [2, 8, 1], [10, 8, 1], [12, 8, 1],
        [2, 9, 2], [9, 9, 2]
    ];
    // ---------- CARCAZ'S PICTURE ----------
    function drawCarcaz(hit) {
        var OUTLINE = "#541f91";
        ctx.translate(1, 1);
        // --- OUTLINE ---
        for (var i = 0; i < CARCAZ_SHAPE.length; i++) {
            var x = CARCAZ_SHAPE[i][0];
            var y = CARCAZ_SHAPE[i][1];
            var w = CARCAZ_SHAPE[i][2];
            pixel(x - 1, y, w + 2, 1, OUTLINE);
            pixel(x, y - 1, w, 1, OUTLINE);
            pixel(x, y + 1, w, 1, OUTLINE);
        }
        // --- ANTENNAE ---
        pixel(2, 0, 1, 1, "#a855f7");
        pixel(10, 0, 1, 1, "#a855f7");
        pixel(3, 1, 1, 1, "#a855f7");
        pixel(9, 1, 1, 1, "#a855f7");
        // --- HEAD HIGHLIGHT ---
        pixel(2, 2, 9, 1, "#c084fc");
        // --- BODY ---
        pixel(1, 3, 11, 1, "#a855f7");
        pixel(0, 4, 13, 1, "#a855f7");
        pixel(0, 5, 13, 1, "#a855f7");
        pixel(0, 6, 13, 1, "#a855f7");
        // --- BOTTOM SHADE ---
        pixel(0, 7, 1, 1, "#7e2fd0");
        pixel(2, 7, 9, 1, "#7e2fd0");
        pixel(12, 7, 1, 1, "#7e2fd0");
        pixel(0, 8, 1, 1, "#7e2fd0");
        pixel(2, 8, 1, 1, "#7e2fd0");
        pixel(10, 8, 1, 1, "#7e2fd0");
        pixel(12, 8, 1, 1, "#7e2fd0");
        pixel(2, 9, 2, 1, "#7e2fd0");
        pixel(9, 9, 2, 1, "#7e2fd0");
        // --- EYES ---
        if (hit === false) {
            pixel(2, 4, 2, 2, "#fff7fb");
            pixel(4, 4, 1, 2, "#382a45");
            pixel(8, 4, 2, 2, "#fff7fb");
            pixel(10, 4, 1, 2, "#382a45");
        }
        else {
            // X eyes (left)
            pixel(2, 4, 1, 1, "#382a45");
            pixel(4, 4, 1, 1, "#382a45");
            pixel(3, 5, 1, 1, "#382a45");
            pixel(2, 6, 1, 1, "#382a45");
            pixel(4, 6, 1, 1, "#382a45");
            // X eyes (right)
            pixel(8, 4, 1, 1, "#382a45");
            pixel(10, 4, 1, 1, "#382a45");
            pixel(9, 5, 1, 1, "#382a45");
            pixel(8, 6, 1, 1, "#382a45");
            pixel(10, 6, 1, 1, "#382a45");
        }
    }
    // ---------- PIGGY'S PICTURE ----------
    function drawPiggy(hit) {
        // --- EARS (outline + inner) ---
        pixel(7, 8, 5, 6, "#713d63");
        pixel(20, 8, 5, 6, "#713d63");
        pixel(8, 9, 3, 4, "#f18ab1");
        pixel(21, 9, 3, 4, "#f18ab1");
        // --- BODY & OUTLINE ---
        pixel(6, 12, 20, 13, "#713d63");
        pixel(7, 13, 18, 11, "#f18ab1");
        // --- TOP HIGHLIGHT & BOTTOM SHADOW ---
        pixel(9, 13, 14, 2, "#f8b1cb");
        pixel(7, 20, 18, 3, "#db6f9b");
        // --- EYES ---
        if (hit === false) {
            pixel(10, 16, 2, 2, "#382a45");
            pixel(20, 16, 2, 2, "#382a45");
        }
        else {
            // X eyes (left)
            pixel(9, 15, 1, 1, "#382a45");
            pixel(11, 15, 1, 1, "#382a45");
            pixel(10, 16, 1, 1, "#382a45");
            pixel(9, 17, 1, 1, "#382a45");
            pixel(11, 17, 1, 1, "#382a45");
            // X eyes (right)
            pixel(19, 15, 1, 1, "#382a45");
            pixel(21, 15, 1, 1, "#382a45");
            pixel(20, 16, 1, 1, "#382a45");
            pixel(19, 17, 1, 1, "#382a45");
            pixel(21, 17, 1, 1, "#382a45");
        }
        // --- BLUSHING CHEEKS ---
        pixel(8, 18, 3, 2, "#f8b1cb");
        pixel(21, 18, 3, 2, "#f8b1cb");
        // --- SNOUT & NOSTRILS ---
        pixel(13, 17, 6, 5, "#f7b0cc");
        pixel(14, 18, 1, 2, "#9f4d73");
        pixel(17, 18, 1, 2, "#9f4d73");
    }
    // ---------- THE HAMMER'S PICTURE ----------
    function drawHammer() {
        // --- HANDLE ---
        pixel(13, 14, 6, 18, "#382a45");
        pixel(14, 14, 4, 16, "#b8793b");
        pixel(16, 14, 2, 16, "#8a5426");
        pixel(14, 25, 4, 5, "#713d63");
        // --- HEAD ---
        pixel(3, 1, 26, 13, "#382a45");
        pixel(4, 2, 24, 11, "#9a8fb5");
        pixel(4, 2, 24, 2, "#c9c4dc");
        pixel(4, 11, 24, 2, "#635477");
        pixel(14, 2, 4, 11, "#ffc857");
        pixel(14, 2, 4, 2, "#fff0a8");
    }
    // ---------- PAGE ELEMENTS ----------
    var board = document.getElementById("holeBoard");
    var timerDisplay = document.getElementById("timerDisplay");
    var scoreDisplay = document.getElementById("scoreDisplay");
    var rewardDisplay = document.getElementById("rewardDisplay");
    var bestDisplay = document.getElementById("bestDisplay");
    var panelNote = document.getElementById("panelNote");
    var countdownDisplay = document.getElementById("countdown");
    var gameOverlay = document.getElementById("gameOverlay");
    var overlayTitle = document.getElementById("overlayTitle");
    var overlayMessage = document.getElementById("overlayMessage");
    var gameInstructions = document.getElementById("gameInstructions");
    var startButton = document.getElementById("startButton");
    var hammer = document.getElementById("hammer");
    var hammerArt = hammer.querySelector(".hammer-art");
    var hammerCanvas = document.getElementById("hammerCanvas");
    // ---------- THE MOUSE CURSOR OVER THE BOARD ----------
    function makeCursor() {
        var cursorCanvas = document.createElement("canvas");
        prepareCanvas(cursorCanvas, 16, 16, 2);
        pixel(3, 1, 10, 5, "#ffc857");
        pixel(3, 1, 10, 1, "#fff0a8");
        pixel(7, 6, 2, 9, "#713d63");
        // The CSS reads this value. "16 4" is the spot that clicks.
        board.style.setProperty("--board-cursor", 'url("' + cursorCanvas.toDataURL("image/png") + '") 16 4, pointer');
    }
    // ---------- GAME STATE ----------
    var score = 0;
    var bestScore = 0;
    var timeLeft = GAME_TIME;
    var playing = false;
    var nextTimeBonusScore = 15;
    var elapsedGameSeconds = 0;
    var nextEventAt = 8;
    var eventSecondsLeft = 0;
    var carcazRushActive = false;
    var clockTimer = null;
    var popTimer = null;
    var countdownTimer = null;
    var startDelayTimer = null;
    var holes = [];
    var canvases = [];
    var holeIsUp = [];
    var holeIsHit = [];
    var holeIsPiggy = [];
    var hideTimers = [];
    var currentShowTime = SHOW_TIME;
    // ---------- HIGH SCORE ----------
    function loadBestScore() {
        try {
            return Number(localStorage.getItem(BEST_KEY)) || 0;
        }
        catch (error) {
            return 0;
        }
    }
    function saveBestScore(value) {
        try {
            localStorage.setItem(BEST_KEY, value);
        }
        catch (error) {
            // Storage can be blocked (private mode). The game still works.
        }
    }
    // ---------- DRAW ONE CHARACTER INTO A HOLE'S CANVAS ----------
    function drawCharacter(index, isPiggy, hit) {
        if (isPiggy === true) {
            prepareCanvas(canvases[index], 22, 19, PIXEL_SIZE);
            ctx.translate(-5, -7);
            drawPiggy(hit);
        }
        else {
            // Carcaz is 13 x 10 pixels, plus 1 pixel of outline on every side.
            prepareCanvas(canvases[index], 15, 12, PIXEL_SIZE);
            drawCarcaz(hit);
        }
    }
    // THE HAMMER AND THE CURSOR
    function drawFixedPictures() {
        prepareCanvas(hammerCanvas, 32, 32, PIXEL_SIZE);
        drawHammer();
        makeCursor();
    }
    // SHOW SCORE, TIME, COINS AND BEST
    function updateScreen() {
        timerDisplay.textContent = timeLeft;
        scoreDisplay.textContent = score;
        rewardDisplay.textContent = Math.floor(score / POINTS_PER_COIN);
        bestDisplay.textContent = bestScore;
    }
    // HOLES
    function createHoles() {
        for (var i = 0; i < NUMBER_OF_HOLES; i++) {
            var button = document.createElement("button");
            button.type = "button";
            button.className = "hole";
            button.setAttribute("data-index", i);
            button.setAttribute("aria-label", "Hole " + (i + 1));
            button.innerHTML =
                '<span class="hole-pit"></span>' +
                    '<span class="hole-window"><span class="pig"><canvas class="pig-canvas"></canvas></span></span>';
            button.addEventListener("click", whackHole);
            board.appendChild(button);
            holes.push(button);
            canvases.push(button.querySelector(".pig-canvas"));
            holeIsUp.push(false);
            holeIsHit.push(false);
            holeIsPiggy.push(false);
            hideTimers.push(null);
            // Start with Carcaz drawn so the canvas is never empty.
            drawCharacter(i, false, false);
        }
    }
    // CARCAZ OR PIGGY POPS OUT AND HIDES
    function popCharacter() {
        // Choose only from holes that are free, so every tick spawns something.
        var freeHoles = [];
        for (var i = 0; i < NUMBER_OF_HOLES; i++) {
            if (holeIsUp[i] === false) {
                freeHoles.push(i);
            }
        }
        if (freeHoles.length === 0) {
            return;
        }
        var index = freeHoles[Math.floor(Math.random() * freeHoles.length)];
        if (Math.random() < PIGGY_CHANCE) {
            holeIsPiggy[index] = true;
            holes[index].classList.add("is-piggy");
        }
        else {
            holeIsPiggy[index] = false;
            holes[index].classList.remove("is-piggy");
        }
        drawCharacter(index, holeIsPiggy[index], false);
        holeIsUp[index] = true;
        holeIsHit[index] = false;
        holes[index].classList.add("up");
        hideTimers[index] = setTimeout(function () {
            hideCharacter(index);
        }, currentShowTime);
    }
    function hideCharacter(index) {
        clearTimeout(hideTimers[index]);
        holeIsUp[index] = false;
        holeIsHit[index] = false;
        holes[index].classList.remove("up");
        holes[index].classList.remove("hit");
        // "is-piggy" stays on purpose
    }
    function hideAllCharacters() {
        for (var i = 0; i < NUMBER_OF_HOLES; i++) {
            hideCharacter(i);
        }
    }
    function whackHole(event) {
        // The hole button that was clicked.
        var index = Number(event.currentTarget.getAttribute("data-index"));
        if (playing === false) {
            return;
        }
        // Only count a hit if something is out and was not whacked yet.
        if (holeIsUp[index] === false || holeIsHit[index] === true) {
            return;
        }
        holeIsHit[index] = true;
        holes[index].classList.add("hit");
        drawCharacter(index, holeIsPiggy[index], true);
        if (holeIsPiggy[index] === true) {
            if (window.CartcadeAudio)
                CartcadeAudio.play("wrong");
            if (score > 0) {
                score = score - 1;
                showFloatingText(index, "-1", "hole-float lose");
            }
            else {
                showFloatingText(index, "0", "hole-float lose");
            }
            showShine(index, "hole-shine ouch");
            flashScoreRed();
        }
        else {
            // Carcaz! Gain a point.
            if (window.CartcadeAudio)
                CartcadeAudio.play("whack");
            var hitPoints = carcazRushActive ? 2 : 1;
            score = score + hitPoints;
            while (score >= nextTimeBonusScore) {
                var difficultyTier = elapsedGameSeconds < 10 ? 0 : (elapsedGameSeconds < 20 ? 1 : 2);
                var extraTime = Math.max(1, 2 - difficultyTier);
                timeLeft += extraTime;
                nextTimeBonusScore += 15 + difficultyTier * 9;
                if (window.CartcadeGameEvent)
                    CartcadeGameEvent("CARCAZ MILESTONE! +" + extraTime + " SECONDS");
            }
            showFloatingText(index, "+" + hitPoints, "hole-float");
            showShine(index, "hole-shine");
        }
        updateScreen();
        clearTimeout(hideTimers[index]);
        hideTimers[index] = setTimeout(function () {
            hideCharacter(index);
        }, 400);
    }
    function showFloatingText(index, text, className) {
        var popup = document.createElement("span");
        popup.className = className;
        popup.textContent = text;
        holes[index].appendChild(popup);
        setTimeout(function () {
            popup.remove();
        }, 600);
    }
    // The score box flashes red if Piggy is hit.
    function flashScoreRed() {
        var card = scoreDisplay.parentNode;
        card.classList.remove("lose-flash");
        void card.offsetWidth; // force a reflow
        card.classList.add("lose-flash");
    }
    function showShine(index, className) {
        var shine = document.createElement("span");
        shine.className = className;
        for (var i = 0; i < 8; i++) {
            var spark = document.createElement("span");
            var angle = (Math.PI / 4) * i;
            // Big and small sparkles take turns.
            if (i % 2 === 0) {
                spark.className = "spark spark-big";
            }
            else {
                spark.className = "spark";
            }
            spark.style.setProperty("--mx", Math.cos(angle));
            spark.style.setProperty("--my", Math.sin(angle));
            shine.appendChild(spark);
        }
        holes[index].appendChild(shine);
        setTimeout(function () {
            shine.remove();
        }, 600);
    }
    // ---------- THE BIG HAMMER ----------
    // The hammer is only for mouse and pen. On touch screens the tap itself
    // is the whack, and the hammer would get in the way.
    function hideHammer() {
        hammer.classList.remove("show");
        document.body.classList.remove("hammer-active");
    }
    function moveHammer(event) {
        if (event.pointerType === "touch") {
            return;
        }
        hammer.style.transform = "translate(" + event.clientX + "px, " + event.clientY + "px)";
        hammer.classList.add("show");
        document.body.classList.add("hammer-active");
    }
    function swingHammer() {
        hammerArt.classList.remove("swing");
        void hammerArt.offsetWidth; // restart the animation
        hammerArt.classList.add("swing");
    }
    board.addEventListener("pointermove", moveHammer);
    board.addEventListener("pointerdown", function (event) {
        if (event.pointerType === "touch") {
            return;
        }
        moveHammer(event);
        swingHammer();
    });
    board.addEventListener("pointerleave", hideHammer);
    // ---------- SAVE THE COINS ----------
    function saveRewards() {
        var earned = Math.floor(score / POINTS_PER_COIN);
        var result = CartCade.awardCoins(earned, {
            game: "CARCAZ'S WHACK-A-MOLE",
            activity: "CARCAZ'S WHACK-A-MOLE",
            score: score
        });
        return { earned: result.earnedCoins, total: result.balance };
    }
    // ---------- START AND END THE GAME ----------
    function startGame() {
        if (window.CartcadeAudio) {
            CartcadeAudio.startMusic();
            CartcadeAudio.play("start");
        }
        clearInterval(clockTimer);
        clearInterval(popTimer);
        clearInterval(countdownTimer);
        clearTimeout(startDelayTimer);
        hideAllCharacters();
        score = 0;
        timeLeft = GAME_TIME;
        nextTimeBonusScore = 15;
        elapsedGameSeconds = 0;
        nextEventAt = 8;
        eventSecondsLeft = 0;
        carcazRushActive = false;
        playing = false; // no whacking during the countdown
        currentShowTime = SHOW_TIME;
        gameOverlay.hidden = true;
        updateScreen();
        runCountdown(COUNTDOWN_FROM);
    }
    // 3... 2... 1...
    function runCountdown(from) {
        var count = from;
        function showNumber() {
            if (window.CartcadeAudio)
                CartcadeAudio.play("countdown");
            countdownDisplay.innerHTML = "<span>" + count + "</span>";
            countdownDisplay.hidden = false;
        }
        showNumber();
        countdownTimer = setInterval(function () {
            count = count - 1;
            if (count > 0) {
                showNumber();
                return;
            }
            //Countdown
            clearInterval(countdownTimer);
            countdownDisplay.hidden = true;
            countdownDisplay.innerHTML = "";
            beginRound();
        }, 1000);
    }
    function beginRound() {
        playing = true;
        clockTimer = setInterval(countDown, 1000);
        // Half a second of calm before the first Carcaz or Piggy appears.
        startDelayTimer = setTimeout(function () {
            popCharacter();
            popTimer = setInterval(popCharacter, POP_EVERY);
        }, FIRST_POP_DELAY);
    }
    function countDown() {
        timeLeft = timeLeft - 1;
        elapsedGameSeconds++;
        if (eventSecondsLeft > 0) {
            eventSecondsLeft--;
            if (eventSecondsLeft <= 0) {
                carcazRushActive = false;
                if (window.CartcadeGameEvent)
                    CartcadeGameEvent("CARCAZ RUSH COMPLETE!");
            }
        }
        else if (elapsedGameSeconds >= nextEventAt) {
            carcazRushActive = true;
            eventSecondsLeft = 5;
            nextEventAt = elapsedGameSeconds + 12;
            if (window.CartcadeGameEvent)
                CartcadeGameEvent("CARCAZ RUSH! CARCAZ HITS ARE WORTH DOUBLE!");
        }
        updateScreen();
        // Speed up: characters pop out more often and hide sooner.
        if (timeLeft === SPEED_UP_AT) {
            currentShowTime = FAST_SHOW_TIME;
            clearInterval(popTimer);
            popTimer = setInterval(popCharacter, FAST_POP_EVERY);
        }
        if (timeLeft <= 0) {
            endGame();
        }
    }
    function endGame() {
        if (!playing) {
            return;
        }
        playing = false;
        if (window.CartcadeAudio)
            CartcadeAudio.finishGame();
        clearInterval(clockTimer);
        clearInterval(popTimer);
        clearInterval(countdownTimer);
        clearTimeout(startDelayTimer);
        hideAllCharacters();
        hideHammer();
        // High score: only a score above 0 can be a record.
        var isNewBest = score > bestScore;
        if (isNewBest) {
            bestScore = score;
            saveBestScore(bestScore);
        }
        updateScreen();
        var rewards = saveRewards();
        gameInstructions.hidden = true;
        overlayTitle.textContent = isNewBest ? "NEW HIGH SCORE!" : "TIME'S UP!";
        overlayMessage.textContent =
            "FINAL SCORE: " + score + "\n" +
                "BEST SCORE: " + bestScore + "\n" +
                "SHOP COINS EARNED: " + rewards.earned + "\n" +
                "TOTAL BALANCE: " + rewards.total;
        startButton.textContent = "▶ PLAY AGAIN";
        gameOverlay.hidden = false;
    }
    startButton.addEventListener("click", startGame);
    window.CartcadePause && window.CartcadePause.register({
        isActive: function () { return playing; },
        pause: function () {
            playing = false;
            clearInterval(clockTimer);
            clearInterval(popTimer);
            clearTimeout(startDelayTimer);
            hideAllCharacters();
            hideHammer();
        },
        resume: function () {
            playing = true;
            clockTimer = setInterval(countDown, 1000);
            popTimer = setInterval(popCharacter, timeLeft <= SPEED_UP_AT ? FAST_POP_EVERY : POP_EVERY);
        },
        restart: startGame,
        mainMenu: function () { window.location.href = "games.html"; }
    });
    // ---------- SET UP THE PAGE ----------
    bestScore = loadBestScore();
    panelNote.textContent = POINTS_PER_COIN + " CARCAZ WHACKS = 1 SHOP COIN";
    createHoles();
    drawFixedPictures();
    updateScreen();
})();
