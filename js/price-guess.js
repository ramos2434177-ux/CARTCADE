// CARTCADE - PRICE GUESS CHALLENGE
// Uses the live Cartcade Shop catalog and the shared Shop Coins reward system.
(async function () {
    "use strict";
    if (window.CartCadeProductsReady) {
        await window.CartCadeProductsReady;
    }
    const ROUND_COUNT = 10;
    const START_TIME = 75;
    const HINT_LIMIT = 2;
    const HINT_PENALTY = 15;
    const FEEDBACK_DELAY = 1250;
    const FALLBACK_IMAGE = "assets/images/product-fallback.svg";
    const elements = {};
    let score = 0;
    let round = 0;
    let accurateGuesses = 0;
    let timeLeft = START_TIME;
    let timerInterval = null;
    let nextRoundTimeout = null;
    let currentProduct = null;
    let selectedProducts = [];
    let roundHistory = [];
    let gameActive = false;
    let guessLocked = false;
    let rewardSubmitted = false;
    let currentStreak = 0;
    let bestStreak = 0;
    let hintsRemaining = HINT_LIMIT;
    let hintsUsed = 0;
    let hintUsedThisRound = false;
    let paused = false;
    let advancePending = false;
    let roundEvent = null;
    let nextTimeBonus = 3;
    let timeBonusCount = 0;
    function getCartCade() {
        return window.CartCade || null;
    }
    function formatPrice(amount) {
        return "₱" + Number(amount || 0).toLocaleString("en-PH", {
            maximumFractionDigits: 0
        });
    }
    function getSellingPrice(product) {
        const regularPrice = Number(product.price);
        const salePrice = Number(product.salePrice);
        if (Number.isFinite(salePrice) && salePrice > 0 && salePrice < regularPrice) {
            return salePrice;
        }
        return regularPrice;
    }
    function getShopProducts() {
        const cartCade = getCartCade();
        let shopProducts = [];
        if (cartCade && typeof cartCade.getProducts === "function") {
            shopProducts = cartCade.getProducts();
        }
        else if (Array.isArray(window.CartCadeProducts)) {
            shopProducts = window.CartCadeProducts;
        }
        return shopProducts.filter(function (product) {
            return product && product.name && Number.isFinite(getSellingPrice(product)) && getSellingPrice(product) > 0;
        }).map(function (product) {
            return {
                id: product.id,
                name: String(product.name),
                category: product.category || "Shop Product",
                description: product.description || "Guess the current selling price of this Cartcade Shop product.",
                image: product.image || FALLBACK_IMAGE,
                alt: product.alt || product.name,
                price: getSellingPrice(product),
                regularPrice: Number(product.price) || getSellingPrice(product),
                isSale: Number(product.salePrice) > 0 && Number(product.salePrice) < Number(product.price)
            };
        });
    }
    function updateCoinDisplay() {
        const cartCade = getCartCade();
        const balance = cartCade && typeof cartCade.getCoinBalance === "function"
            ? cartCade.getCoinBalance()
            : 0;
        elements.coinBalance.textContent = Number(balance).toLocaleString("en-PH");
        if (elements.totalBalance) {
            elements.totalBalance.textContent = Number(balance).toLocaleString("en-PH");
        }
        return balance;
    }
    function showScreen(screenId) {
        document.querySelectorAll(".price-guess-page .screen").forEach(function (screen) {
            screen.classList.add("hidden");
        });
        document.getElementById(screenId).classList.remove("hidden");
    }
    function shuffleProducts(source) {
        const shuffled = source.slice();
        for (let index = shuffled.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
        }
        return shuffled.slice(0, Math.min(ROUND_COUNT, shuffled.length));
    }
    function chooseRoundEvents(productCount) {
        const availableRounds = [];
        for (let index = 1; index < productCount - 1; index++) {
            availableRounds.push(index);
        }
        for (let index = availableRounds.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [availableRounds[index], availableRounds[swapIndex]] = [availableRounds[swapIndex], availableRounds[index]];
        }
        const events = {};
        if (availableRounds.length > 0)
            events[availableRounds[0]] = "flash";
        if (availableRounds.length > 2)
            events[availableRounds[2]] = "precision";
        return events;
    }
    function clearGameTimers() {
        window.clearInterval(timerInterval);
        window.clearTimeout(nextRoundTimeout);
        timerInterval = null;
        nextRoundTimeout = null;
    }
    function updateTimerDisplay() {
        elements.timer.textContent = String(Math.max(0, timeLeft));
        elements.timer.parentElement.classList.toggle("timer-warning", timeLeft <= 15);
    }
    function updateProgress() {
        const completed = Math.min(round, selectedProducts.length);
        const percentage = selectedProducts.length ? (completed / selectedProducts.length) * 100 : 0;
        elements.roundProgress.style.width = percentage + "%";
        elements.progressTrack.setAttribute("aria-valuemax", String(selectedProducts.length));
        elements.progressTrack.setAttribute("aria-valuenow", String(completed));
    }
    function setGuessControlsDisabled(disabled) {
        elements.priceInput.disabled = disabled;
        elements.submitGuessButton.disabled = disabled;
        elements.skipButton.disabled = disabled;
        elements.hintButton.disabled = disabled || hintsRemaining <= 0 || hintUsedThisRound;
    }
    function resetRoundControls() {
        guessLocked = false;
        hintUsedThisRound = false;
        elements.priceInput.value = "";
        elements.feedback.textContent = "";
        elements.feedback.className = "feedback";
        elements.hintText.textContent = "Enter your guess in Philippine pesos.";
        elements.hintsRemaining.textContent = "HINTS: " + hintsRemaining;
        setGuessControlsDisabled(false);
        elements.priceInput.focus();
    }
    function startGame() {
        const cartCade = getCartCade();
        const shopProducts = getShopProducts();
        if (!cartCade || typeof cartCade.awardCoins !== "function") {
            elements.resultMessage.textContent = "The Cartcade rewards system could not be loaded. Please refresh the page.";
            return;
        }
        if (shopProducts.length < 3) {
            elements.resultMessage.textContent = "The Shop catalog does not have enough products to start a round.";
            return;
        }
        clearGameTimers();
        score = 0;
        round = 0;
        accurateGuesses = 0;
        timeLeft = START_TIME;
        currentStreak = 0;
        bestStreak = 0;
        hintsRemaining = HINT_LIMIT;
        hintsUsed = 0;
        hintUsedThisRound = false;
        nextTimeBonus = 3;
        timeBonusCount = 0;
        roundHistory = [];
        roundEvent = null;
        paused = false;
        advancePending = false;
        gameActive = true;
        guessLocked = false;
        rewardSubmitted = false;
        selectedProducts = shuffleProducts(shopProducts);
        roundEvents = chooseRoundEvents(selectedProducts.length);
        elements.score.textContent = "0";
        elements.round.textContent = "1 / " + selectedProducts.length;
        elements.combo.textContent = "0";
        updateTimerDisplay();
        elements.roundProgress.style.width = "0%";
        elements.progressTrack.setAttribute("aria-valuemax", String(selectedProducts.length));
        elements.progressTrack.setAttribute("aria-valuenow", "0");
        elements.hintsRemaining.textContent = "HINTS: " + hintsRemaining;
        showScreen("playScreen");
        if (window.CartcadeAudio) {
            window.CartcadeAudio.startMusic();
            window.CartcadeAudio.play("start");
        }
        loadProduct();
        startTimer();
    }
    function loadProduct() {
        if (!gameActive)
            return;
        if (round >= selectedProducts.length) {
            endGame();
            return;
        }
        currentProduct = selectedProducts[round];
        roundEvent = roundEvents[round] || null;
        elements.productName.textContent = currentProduct.name;
        elements.productCategory.textContent = currentProduct.category.toUpperCase();
        elements.productDescription.textContent = currentProduct.description;
        elements.productImage.src = currentProduct.image;
        elements.productImage.alt = currentProduct.alt;
        elements.productImage.onerror = function () {
            this.onerror = null;
            this.src = FALLBACK_IMAGE;
        };
        elements.saleBadge.classList.toggle("hidden", !currentProduct.isSale);
        elements.round.textContent = (round + 1) + " / " + selectedProducts.length;
        elements.roundEventTag.classList.toggle("hidden", !roundEvent);
        if (roundEvent === "flash") {
            elements.roundEventTag.textContent = "FLASH DEAL • DOUBLE POINTS";
        }
        else if (roundEvent === "precision") {
            elements.roundEventTag.textContent = "PRECISION ROUND • BONUS FOR 5% ACCURACY";
        }
        else {
            elements.roundEventTag.textContent = "";
        }
        updateProgress();
        resetRoundControls();
    }
    // Each round is scored by how close the guess is to the current Shop price.
    function calculatePoints(percentageDifference) {
        if (percentageDifference === 0)
            return 100;
        if (percentageDifference <= 0.03)
            return 90;
        if (percentageDifference <= 0.06)
            return 80;
        if (percentageDifference <= 0.10)
            return 70;
        if (percentageDifference <= 0.15)
            return 55;
        if (percentageDifference <= 0.20)
            return 40;
        if (percentageDifference <= 0.30)
            return 25;
        if (percentageDifference <= 0.40)
            return 10;
        return 0;
    }
    function getPriceRange(price) {
        if (price < 500)
            return "₱1 - ₱499";
        if (price < 1000)
            return "₱500 - ₱999";
        if (price < 2000)
            return "₱1,000 - ₱1,999";
        if (price < 5000)
            return "₱2,000 - ₱4,999";
        if (price < 10000)
            return "₱5,000 - ₱9,999";
        return "₱10,000 or more";
    }
    function useHint() {
        if (!gameActive || guessLocked || paused || hintsRemaining <= 0 || hintUsedThisRound)
            return;
        hintsRemaining--;
        hintsUsed++;
        hintUsedThisRound = true;
        elements.hintsRemaining.textContent = "HINTS: " + hintsRemaining;
        elements.hintText.textContent = "PRICE RANGE: " + getPriceRange(currentProduct.price) + " • THIS HINT COSTS 15 ROUND POINTS.";
        elements.hintButton.disabled = true;
        if (window.CartcadeAudio)
            window.CartcadeAudio.play("hit");
    }
    function showFeedback(message, type) {
        elements.feedback.textContent = message;
        elements.feedback.className = "feedback " + type;
    }
    function recordRound(guess, points, basePoints, percentage, skipped) {
        roundHistory.push({
            product: currentProduct,
            guess: guess,
            points: points,
            basePoints: basePoints,
            difference: guess === null ? null : Math.abs(guess - currentProduct.price),
            percentage: percentage,
            skipped: Boolean(skipped)
        });
    }
    function finishCurrentRound(guess, skipped) {
        if (!gameActive || guessLocked || paused)
            return;
        guessLocked = true;
        setGuessControlsDisabled(true);
        let points = 0;
        let basePoints = 0;
        let percentage = null;
        let feedbackMessage = "";
        const actualPrice = currentProduct.price;
        if (skipped) {
            currentStreak = 0;
            feedbackMessage = "PRODUCT SKIPPED. THE SHOP PRICE WAS " + formatPrice(actualPrice) + ".";
            elements.combo.textContent = "0";
            showFeedback(feedbackMessage, "feedback-neutral");
            if (window.CartcadeAudio)
                window.CartcadeAudio.play("wrong");
        }
        else {
            const difference = Math.abs(guess - actualPrice);
            percentage = difference / actualPrice;
            basePoints = calculatePoints(percentage);
            if (hintUsedThisRound)
                basePoints = Math.max(0, basePoints - HINT_PENALTY);
            let comboBonus = 0;
            if (percentage <= 0.20) {
                accurateGuesses++;
                currentStreak++;
                bestStreak = Math.max(bestStreak, currentStreak);
                comboBonus = Math.min(30, Math.max(0, currentStreak - 1) * 10);
            }
            else {
                currentStreak = 0;
            }
            elements.combo.textContent = String(currentStreak);
            points = basePoints + comboBonus;
            if (roundEvent === "flash")
                points *= 2;
            if (roundEvent === "precision" && percentage <= 0.05)
                points += 30;
            score += points;
            if (percentage === 0) {
                feedbackMessage = "PERFECT PRICE! ";
            }
            else if (percentage <= 0.10) {
                feedbackMessage = "GREAT GUESS! ";
            }
            else if (percentage <= 0.20) {
                feedbackMessage = "CLOSE ENOUGH! ";
            }
            else {
                feedbackMessage = "NOT QUITE. ";
            }
            feedbackMessage += "YOU GUESSED " + formatPrice(guess) + ". SHOP PRICE: " + formatPrice(actualPrice) + ". +" + points + " POINTS.";
            if (hintUsedThisRound)
                feedbackMessage += " HINT PENALTY APPLIED.";
            if (roundEvent === "flash" && points > 0)
                feedbackMessage += " FLASH DEAL BONUS!";
            if (roundEvent === "precision" && percentage <= 0.05)
                feedbackMessage += " PRECISION BONUS +30!";
            if (percentage <= 0.20) {
                if (accurateGuesses >= nextTimeBonus) {
                    const timeBonus = Math.max(1, 3 - timeBonusCount);
                    timeLeft += timeBonus;
                    timeBonusCount++;
                    nextTimeBonus += 3;
                    updateTimerDisplay();
                    if (window.CartcadeGameEvent) {
                        window.CartcadeGameEvent("ACCURACY BONUS! +" + timeBonus + " SECONDS");
                    }
                }
                if (currentStreak >= 2 && window.CartcadeGameEvent) {
                    window.CartcadeGameEvent(currentStreak + " GUESS COMBO! +" + comboBonus + " BONUS POINTS");
                }
                showFeedback(feedbackMessage, "feedback-good");
            }
            else {
                showFeedback(feedbackMessage, "feedback-bad");
            }
            if (window.CartcadeAudio)
                window.CartcadeAudio.play(points > 0 ? "success" : "wrong");
        }
        if (skipped) {
            recordRound(null, 0, 0, null, true);
        }
        else {
            recordRound(guess, points, basePoints, percentage, false);
        }
        elements.score.textContent = score.toLocaleString("en-PH");
        round++;
        nextRoundTimeout = window.setTimeout(function () {
            if (!gameActive)
                return;
            if (paused) {
                advancePending = true;
                return;
            }
            advanceRound();
        }, FEEDBACK_DELAY);
    }
    function submitGuess() {
        if (!gameActive || guessLocked || paused)
            return;
        const rawGuess = elements.priceInput.value.trim();
        const guess = Number(rawGuess);
        if (!rawGuess || !Number.isFinite(guess) || guess <= 0 || guess > 1000000 || !Number.isInteger(guess)) {
            showFeedback("ENTER A WHOLE NUMBER BETWEEN ₱1 AND ₱1,000,000.", "feedback-bad");
            if (window.CartcadeAudio)
                window.CartcadeAudio.play("wrong");
            elements.priceInput.focus();
            return;
        }
        finishCurrentRound(guess, false);
    }
    function skipProduct() {
        finishCurrentRound(null, true);
    }
    function advanceRound() {
        if (!gameActive)
            return;
        advancePending = false;
        nextRoundTimeout = null;
        if (round >= selectedProducts.length) {
            endGame();
        }
        else {
            loadProduct();
        }
    }
    function startTimer() {
        if (timerInterval !== null)
            window.clearInterval(timerInterval);
        timerInterval = window.setInterval(function () {
            if (!gameActive || paused)
                return;
            timeLeft--;
            updateTimerDisplay();
            if (timeLeft <= 0)
                endGame();
        }, 1000);
    }
    function renderAnswerReview() {
        elements.answerReviewList.innerHTML = "";
        if (roundHistory.length === 0) {
            const empty = document.createElement("p");
            empty.className = "review-empty";
            empty.textContent = "No products were answered this round.";
            elements.answerReviewList.appendChild(empty);
            return;
        }
        roundHistory.forEach(function (entry, index) {
            const row = document.createElement("article");
            row.className = "answer-review-item";
            const image = document.createElement("img");
            image.src = entry.product.image || FALLBACK_IMAGE;
            image.alt = entry.product.alt || entry.product.name;
            image.onerror = function () {
                this.onerror = null;
                this.src = FALLBACK_IMAGE;
            };
            const details = document.createElement("div");
            details.className = "review-product-details";
            const name = document.createElement("strong");
            name.textContent = entry.product.name;
            const yourGuess = document.createElement("span");
            yourGuess.textContent = entry.skipped ? "Your guess: Skipped" : "Your guess: " + formatPrice(entry.guess);
            const actualPrice = document.createElement("span");
            actualPrice.textContent = "Shop price: " + formatPrice(entry.product.price);
            details.append(name, yourGuess, actualPrice);
            const points = document.createElement("strong");
            points.className = "review-points";
            points.textContent = "+" + entry.points;
            row.append(image, details, points);
            elements.answerReviewList.appendChild(row);
        });
    }
    function endGame() {
        if (!gameActive)
            return;
        gameActive = false;
        clearGameTimers();
        const earnedCoins = Math.min(25, Math.floor(score / 20));
        elements.finalScore.textContent = score.toLocaleString("en-PH");
        elements.correctGuesses.textContent = accurateGuesses + " / " + selectedProducts.length;
        elements.bestCombo.textContent = String(bestStreak);
        elements.hintsUsed.textContent = hintsUsed + " / " + HINT_LIMIT;
        elements.coinsEarned.textContent = String(earnedCoins);
        if (timeLeft <= 0 && roundHistory.length < selectedProducts.length) {
            elements.resultTitle.textContent = "TIME'S UP!";
            elements.resultMessage.textContent = "The clock ran out. Here is how you did.";
        }
        else if (accurateGuesses >= 8) {
            elements.resultTitle.textContent = "PRICE MASTER!";
            elements.resultMessage.textContent = "Amazing shopping knowledge. You know your Cartcade prices!";
        }
        else if (accurateGuesses >= 5) {
            elements.resultTitle.textContent = "GREAT SHOPPER!";
            elements.resultMessage.textContent = "Nice work! You were close on several products.";
        }
        else if (accurateGuesses >= 2) {
            elements.resultTitle.textContent = "GOOD TRY!";
            elements.resultMessage.textContent = "Keep practicing and learn the prices around the shop.";
        }
        else {
            elements.resultTitle.textContent = "ROUND COMPLETE";
            elements.resultMessage.textContent = "Keep playing. Every round helps you learn the shop!";
        }
        const cartCade = getCartCade();
        if (!rewardSubmitted && cartCade && typeof cartCade.awardCoins === "function") {
            rewardSubmitted = true;
            if (earnedCoins > 0) {
                const awardResult = cartCade.awardCoins(earnedCoins, {
                    game: "Price Guess",
                    activity: "PRICE GUESS",
                    score: score,
                    description: "Completed Price Guess with " + accurateGuesses + " accurate guesses out of " + selectedProducts.length + "."
                });
                elements.coinsEarned.textContent = String(awardResult.earnedCoins);
            }
        }
        updateCoinDisplay();
        renderAnswerReview();
        showScreen("resultScreen");
        if (window.CartcadeAudio)
            window.CartcadeAudio.finishGame();
    }
    function initialize() {
        elements.coinBalance = document.getElementById("coinBalance");
        elements.score = document.getElementById("score");
        elements.round = document.getElementById("round");
        elements.combo = document.getElementById("combo");
        elements.timer = document.getElementById("timer");
        elements.priceInput = document.getElementById("priceInput");
        elements.productName = document.getElementById("productName");
        elements.productCategory = document.getElementById("productCategory");
        elements.productDescription = document.getElementById("productDescription");
        elements.productImage = document.getElementById("productImage");
        elements.saleBadge = document.getElementById("saleBadge");
        elements.feedback = document.getElementById("feedback");
        elements.hintText = document.getElementById("hintText");
        elements.hintsRemaining = document.getElementById("hintsRemaining");
        elements.hintButton = document.getElementById("hintButton");
        elements.skipButton = document.getElementById("skipButton");
        elements.submitGuessButton = document.getElementById("submitGuessButton");
        elements.roundEventTag = document.getElementById("roundEventTag");
        elements.roundProgress = document.getElementById("roundProgress");
        elements.progressTrack = document.querySelector(".progress-track");
        elements.finalScore = document.getElementById("finalScore");
        elements.correctGuesses = document.getElementById("correctGuesses");
        elements.bestCombo = document.getElementById("bestCombo");
        elements.hintsUsed = document.getElementById("hintsUsed");
        elements.coinsEarned = document.getElementById("coinsEarned");
        elements.totalBalance = document.getElementById("totalBalance");
        elements.resultTitle = document.getElementById("resultTitle");
        elements.resultMessage = document.getElementById("resultMessage");
        elements.answerReviewList = document.getElementById("answerReviewList");
        elements.coinBalance.textContent = "0";
        document.getElementById("startGameButton").addEventListener("click", startGame);
        elements.submitGuessButton.addEventListener("click", submitGuess);
        elements.skipButton.addEventListener("click", skipProduct);
        elements.hintButton.addEventListener("click", useHint);
        document.getElementById("playAgainButton").addEventListener("click", startGame);
        elements.priceInput.addEventListener("keydown", function (event) {
            if (event.key === "Enter") {
                event.preventDefault();
                submitGuess();
            }
        });
        elements.priceInput.addEventListener("input", function () {
            if (elements.feedback.classList.contains("feedback-bad") && !guessLocked) {
                elements.feedback.textContent = "";
                elements.feedback.className = "feedback";
            }
        });
        updateCoinDisplay();
        showScreen("startScreen");
    }
    let roundEvents = {};
    window.CartcadePause && window.CartcadePause.register({
        isActive: function () { return gameActive; },
        pause: function () {
            paused = true;
            if (timerInterval !== null)
                window.clearInterval(timerInterval);
            timerInterval = null;
        },
        resume: function () {
            paused = false;
            startTimer();
            if (advancePending)
                advanceRound();
        },
        restart: startGame,
        mainMenu: function () { window.location.href = "games.html"; }
    });
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize, { once: true });
    }
    else {
        initialize();
    }
    window.addEventListener("pagehide", clearGameTimers);
})();
