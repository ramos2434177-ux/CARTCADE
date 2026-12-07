const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const BASE_WIDTH = 900;
const BASE_HEIGHT = 500;

const gameLayout = {
    width: 900,
    height: 500,
    scale: 1,
    boothTop: 85,
    awningHeight: 113,
    counterHeight: 38
};

function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();

    canvas.width = Math.max(1, Math.round(rect.width));
    canvas.height = Math.max(1, Math.round(rect.height));

    gameLayout.width = canvas.width;
    gameLayout.height = canvas.height;

    gameLayout.scale = Math.min(
        canvas.width / BASE_WIDTH,
        canvas.height / BASE_HEIGHT
    );

    gameLayout.boothTop = 85 * gameLayout.scale;
    gameLayout.awningHeight = 113 * gameLayout.scale;
    gameLayout.counterHeight = 38 * gameLayout.scale;

    if (!isRunning) {
        drawGame();
    }
}

window.addEventListener("resize", resizeCanvas);
window.addEventListener("load", resizeCanvas);

// Game overlays
const startOverlay = document.getElementById("startOverlay");
const resultsOverlay = document.getElementById("resultsOverlay");

// Buttons
const startButton = document.getElementById("startButton");
const playAgainButton = document.getElementById("playAgainButton");
const mainMenuButton = document.getElementById("mainMenuButton");

// Statistics
const scoreDisplay = document.getElementById("scoreValue");
const timeDisplay = document.getElementById("timeValue");
const shopCoinsDisplay = document.getElementById("shopCoinsValue");
const totalBalanceDisplay = document.getElementById("totalBalance");
const finalScoreDisplay = document.getElementById("finalScore");
const coinsEarnedDisplay = document.getElementById("coinsEarned");

// Game variables
let score = 0;
let hits = 0;
let penaltyHits = 0;
let timeRemaining = 45;
let coinsEarned = 0;
let totalShopCoins = CartCade.getCoinBalance();

let targets = [];
let particles = [];
let floatingTexts = [];

let screenFlashColor = null;
let screenFlashTimer = 0;

let isRunning = false;

let animationFrameId = null;
let lastFrameTime = null;
let spawnTimer = 0;
let nextTimeBonusScore = 450;
let gameElapsed = 0;
let nextEventAt = 11;
let eventTimeLeft = 0;
let doubleDiscountActive = false;

function triggerScreenFlash(color) {
    screenFlashColor = color;
    screenFlashTimer = 120;
}

// Custom crosshair
const crosshair = {
    x: canvas.width / 2,
    y: canvas.height / 2
};

// Target types
const targetTypes = [
    {
        label: "JACKPOT",
        color: "#F7C948",
        points: 100,
        radius: 31
    },
    {
        label: "SALE",
        color: "#FF5757",
        points: 10,
        radius: 27
    },
    {
        label: "COIN",
        color: "#FFD45C",
        points: 25,
        radius: 23
    },
    {
        label: "VOUCHER",
        color: "#42D6A4",
        points: 50,
        radius: 30
    },
    {
        label: "EXPIRED",
        color: "#9B72CF",
        points: -15,
        radius: 30
    }
];

// Update displayed statistics
function updateStats() {
    scoreDisplay.textContent = score;
    shopCoinsDisplay.textContent = calculateShopCoins(score);
    timeDisplay.textContent = Math.ceil(timeRemaining);
}

// Difficulty rises with time played and does not reset when bonus time is earned.
function getDifficultyTier() {
    if (gameElapsed < 12) return 0;
    if (gameElapsed < 27) return 1;
    return 2;
}

function getDifficulty() {
    const tier = getDifficultyTier();
    if (tier === 0) {
        return {
            spawnInterval: 850,
            maxTargets: 5,
            speed: 2.0,
            lifespan: 2500
        };
    } else if (tier === 1) {
        return {
            spawnInterval: 620,
            maxTargets: 7,
            speed: 2.8,
            lifespan: 1950
        };
    } else {
        return {
            spawnInterval: 420,
            maxTargets: 9,
            speed: 3.6,
            lifespan: 1550
        };
    }
}

// Track crosshair movement
canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();

    crosshair.x =
        (event.clientX - rect.left) * (canvas.width / rect.width);

    crosshair.y =
        (event.clientY - rect.top) * (canvas.height / rect.height);

    if (!isRunning) {
        drawGame();
    }
});

// Shooting and hit detection
canvas.addEventListener("click", () => {
    if (!isRunning) return;
    let shotHit = false;

    for (let i = targets.length - 1; i >= 0; i--) {
        const target = targets[i];

        const dx = crosshair.x - target.x;
        const dy = crosshair.y - target.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance <= target.radius) {
            shotHit = true;

            if (target.type.points < 0) {
                penaltyHits++;
                if (window.CartcadeAudio) CartcadeAudio.play("wrong");
            } else if (window.CartcadeAudio) {
                CartcadeAudio.play("success");
            }

            let gainedPoints = target.type.points;
            if (gainedPoints > 0 && doubleDiscountActive) gainedPoints *= 2;
            score = Math.max(0, score + gainedPoints);

            const difficultyTier = getDifficultyTier();
            if (target.type.label === "JACKPOT") {
                const jackpotTime = Math.max(1, 2 - difficultyTier);
                timeRemaining += jackpotTime;
                if (window.CartcadeGameEvent) CartcadeGameEvent("JACKPOT! +" + jackpotTime + " SECONDS");
            }
            while (score >= nextTimeBonusScore) {
                const extraTime = Math.max(1, 2 - difficultyTier);
                timeRemaining += extraTime;
                nextTimeBonusScore += 450 + difficultyTier * 250;
                if (window.CartcadeGameEvent) CartcadeGameEvent("SALE MILESTONE! +" + extraTime + " SECONDS");
            }

            hits++;

            // Create pixel particles at the target's position
            let particleColor = target.type.points < 0 ? "#B66BFF" : "#FFD700";
            createPixelParticles(target.x, target.y, particleColor);

            createFloatingText(target.x, target.y, gainedPoints);

            // Trigger screen flash
            let flashColor = target.type.points < 0
                ? "rgba(255, 50, 80, 0.25)"
                : "rgba(255, 215, 0, 0.25)";

            triggerScreenFlash(flashColor);

            targets.splice(i, 1);

            updateStats();
            drawGame();

            break;
        }
    }

    // Deduct points for missed shots
    if (!shotHit) {
        if (window.CartcadeAudio) CartcadeAudio.play("miss");
        score = Math.max(0, score - 10);
        createFloatingText(crosshair.x, crosshair.y, -10);
        updateStats();
    }
});

function createFloatingText(x, y, points) {
    floatingTexts.push({
        x: x,
        y: y,
        text: points > 0 ? `+${points}` : `${points}`,
        color: points < 0 ? "#FF6B6B" : "#FFD700",
        life: 45
    });
}

// Start or restart the game
function startGame() {
    if (window.CartcadeAudio) { CartcadeAudio.startMusic(); CartcadeAudio.play("start"); }
    score = 0;
    hits = 0;
    penaltyHits = 0;
    timeRemaining = 45;
    nextTimeBonusScore = 450;
    gameElapsed = 0;
    nextEventAt = 11;
    eventTimeLeft = 0;
    doubleDiscountActive = false;
    coinsEarned = 0;

    targets = [];

    crosshair.x = canvas.width / 2;
    crosshair.y = canvas.height / 2;

    isRunning = true;

    lastFrameTime = null;
    spawnTimer = 0;

    startOverlay.style.display = "none";
    resultsOverlay.style.display = "none";

    updateStats();

    if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
    }

    animationFrameId = requestAnimationFrame(gameLoop);
}

function calculateShopCoins(finalScore) {
    if (finalScore >= 2000) {
        return 20;
    } else if (finalScore >= 900) {
        return 15;
    } else if (finalScore >= 700) {
        return 12;
    } else if (finalScore >= 500) {
        return 8;
    } else if (finalScore >= 300) {
        return 5;
    } else if (finalScore >= 100) {
        return 2;
    } else if (finalScore >= 50) {
        return 1;
    } else {
        return 0;
    }
}

// End the game
function endGame() {
    if (!isRunning) {
        return;
    }

    isRunning = false;
    if (window.CartcadeAudio) CartcadeAudio.finishGame();

    timeRemaining = 0;
    coinsEarned = calculateShopCoins(score);

    const rewardResult = CartCade.awardCoins(coinsEarned, {
        game: "FLASH SALE FRENZY",
        activity: "FLASH SALE FRENZY",
        score: score
    });
    totalShopCoins = rewardResult.balance;

    totalBalanceDisplay.textContent = totalShopCoins;
    finalScoreDisplay.textContent = score;
    coinsEarnedDisplay.textContent = coinsEarned;

    updateStats();
    drawGame();
    resultsOverlay.style.display = "flex";
}

// Return to the main menu
function returnToMenu() {
    isRunning = false;

    if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
    }

    targets = [];

    startOverlay.style.display = "flex";
    resultsOverlay.style.display = "none";

    drawGame();
}

// Create a new target
function spawnTarget() {
    const type = Math.random() < 0.07
        ? targetTypes[0]
        : targetTypes[1 + Math.floor(Math.random() * (targetTypes.length - 1))];

    const difficulty = getDifficulty();

    // Get playable boundaries based on target size
    const bounds = {
        minX: 30 + type.radius,
        maxX: canvas.width - 30 - type.radius,
        minY: 110 + type.radius,
        maxY: canvas.height - 46 - type.radius
    };

    // Give each target a slightly different speed
    const speed = difficulty.speed * (0.9 + Math.random() * 0.2);

    // Randomly select a movement pattern
    const movementPatterns = ["horizontal", "vertical", "diagonal"];

    const movement = movementPatterns[
        Math.floor(Math.random() * movementPatterns.length)
    ];

    let dx = 0;
    let dy = 0;

    if (movement === "horizontal") {
        dx = (Math.random() < 0.5 ? -1 : 1) * speed;
    } else if (movement === "vertical") {
        dy = (Math.random() < 0.5 ? -1 : 1) * speed;
    } else {
        dx = (Math.random() < 0.5 ? -1 : 1) * speed;
        dy = (Math.random() < 0.5 ? -1 : 1) * speed;
    }

    const target = {
        x: Math.random() * (bounds.maxX - bounds.minX) + bounds.minX,
        y: Math.random() * (bounds.maxY - bounds.minY) + bounds.minY,

        dx: dx,
        dy: dy,

        radius: type.radius,
        type: type,

        movement: movement,

        // Target lifespan in milliseconds
        lifeRemaining: difficulty.lifespan,

        // Spawn glow duration in milliseconds
        spawnGlowRemaining: 450
    };

    targets.push(target);
}

// Move targets
function updateTargets(deltaTime) {
    const movementSpeed = 1.5;
    const movementScale = (deltaTime / 16.67) * movementSpeed;

    targets.forEach((target) => {
        // Decrease spawn glow timer
        if (target.spawnGlowRemaining > 0) {
            target.spawnGlowRemaining -= deltaTime;

            if (target.spawnGlowRemaining < 0) {
                target.spawnGlowRemaining = 0;
            }
        }

        // Decrease the target's remaining lifespan
        target.lifeRemaining -= deltaTime;

        // Move target
        target.x += target.dx * movementScale;
        target.y += target.dy * movementScale;

        // Get playable boundaries based on target size
        const bounds = {
            minX: 30 + target.radius,
            maxX: canvas.width - 30 - target.radius,
            minY: 130 + target.radius,
            maxY: canvas.height - 46 - target.radius
        };

        // Bounce off horizontal boundaries
        if (target.x >= bounds.maxX && target.dx > 0) {
            target.x = bounds.maxX;
            target.dx *= -1;
        }

        if (target.x <= bounds.minX && target.dx < 0) {
            target.x = bounds.minX;
            target.dx *= -1;
        }

        // Bounce off vertical boundaries
        if (target.y >= bounds.maxY && target.dy > 0) {
            target.y = bounds.maxY;
            target.dy *= -1;
        }

        if (target.y <= bounds.minY && target.dy < 0) {
            target.y = bounds.minY;
            target.dy *= -1;
        }
    });

    // Remove targets whose lifespan has expired
    targets = targets.filter(target => target.lifeRemaining > 0);
}

// ==========================================
// PIXEL ART DRAWING HELPER
// ==========================================

function drawPixelBlock(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
}

// Draw targets
// ==========================================
// PIXEL-ART SALE TAG
// ==========================================

function drawPixelSaleTag() {
    // Drop shadow
    drawPixelBlock(-9, -7, 20, 14, "#402338");
    drawPixelBlock(-11, -5, 5, 10, "#402338");

    // Dark outline
    drawPixelBlock(-12, -9, 19, 18, "#54263E");
    drawPixelBlock(5, -5, 6, 10, "#54263E");

    // Main red tag
    drawPixelBlock(-10, -7, 17, 14, "#FF5757");
    drawPixelBlock(5, -4, 4, 8, "#FF5757");
    drawPixelBlock(7, -2, 4, 4, "#FF5757");

    // Bright upper highlight
    drawPixelBlock(-9, -6, 13, 2, "#FFAAAA");

    // Lower shadow
    drawPixelBlock(-9, 5, 15, 2, "#D63D53");

    // Tag hole
    drawPixelBlock(-8, -2, 3, 3, "#FFF0A8");
    drawPixelBlock(-7, -1, 1, 1, "#8C3850");

    // SALE lettering
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 6px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SALE", 1, 0.5);
}


// ==========================================
// PIXEL-ART GOLD COIN
// ==========================================

function drawPixelCoinTarget() {
    // Offset shadow
    drawPixelBlock(-7, -11, 16, 22, "rgba(48, 36, 67, 0.6)");
    drawPixelBlock(-11, -7, 22, 14, "rgba(48, 36, 67, 0.6)");

    // Dark outer outline
    drawPixelBlock(-7, -10, 14, 20, "#9A601B");
    drawPixelBlock(-10, -7, 20, 14, "#9A601B");

    // Main gold body
    drawPixelBlock(-6, -9, 12, 18, "#FFC857");
    drawPixelBlock(-9, -6, 18, 12, "#FFC857");

    // Bright highlights
    drawPixelBlock(-4, -8, 3, 13, "#FFF0A8");
    drawPixelBlock(-7, -4, 3, 7, "#FFE28A");

    // Dark gold shading
    drawPixelBlock(4, -6, 3, 12, "#D99B27");
    drawPixelBlock(-4, 7, 9, 2, "#D99B27");

    // Inner coin emblem
    drawPixelBlock(-2, -5, 5, 10, "#E4A52F");
    drawPixelBlock(-4, -2, 9, 4, "#E4A52F");

    // Center symbol
    ctx.fillStyle = "#FFF8D6";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("₱", 0, 1);

    // Small sparkle
    drawPixelBlock(4, -7, 2, 2, "#FFFFFF");
}


// ==========================================
// PIXEL-ART VOUCHER
// ==========================================

function drawPixelVoucher() {
    // Drop shadow
    drawPixelBlock(-11, -7, 24, 16, "rgba(48, 36, 67, 0.55)");

    // Dark ticket outline
    drawPixelBlock(-12, -9, 24, 18, "#18513F");

    // Main ticket
    drawPixelBlock(-10, -7, 20, 14, "#42D6A4");

    // Ticket highlights
    drawPixelBlock(-9, -6, 15, 2, "#A3FFE0");
    drawPixelBlock(-9, 5, 18, 2, "#28A77E");

    // Ticket notches
    drawPixelBlock(-12, -2, 2, 4, "#24143D");
    drawPixelBlock(10, -2, 2, 4, "#24143D");

    // Decorative divider
    for (let y = -5; y <= 5; y += 3) {
        drawPixelBlock(5, y, 1, 2, "#E8FFF5");
    }

    // Discount symbol
    ctx.fillStyle = "#124F3C";
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("50%", -2, 0);

    // Small shine
    drawPixelBlock(-8, -4, 3, 1, "#FFFFFF");
}


// ==========================================
// PIXEL-ART EXPIRED COUPON
// ==========================================

function drawPixelExpiredCoupon() {
    // Drop shadow
    drawPixelBlock(-11, -7, 24, 16, "rgba(48, 36, 67, 0.55)");

    // Dark outline
    drawPixelBlock(-12, -9, 24, 18, "#40264F");

    // Purple coupon body
    drawPixelBlock(-10, -7, 20, 14, "#9B72CF");

    // Upper highlight
    drawPixelBlock(-9, -6, 16, 2, "#C8A6F0");

    // Bottom shadow
    drawPixelBlock(-9, 5, 18, 2, "#70469D");

    // Side notches
    drawPixelBlock(-12, -2, 2, 4, "#24143D");
    drawPixelBlock(10, -2, 2, 4, "#24143D");

    // Large pixel X
    drawPixelBlock(-5, -4, 3, 3, "#FFFFFF");
    drawPixelBlock(2, -4, 3, 3, "#FFFFFF");
    drawPixelBlock(-2, -1, 4, 3, "#FFFFFF");
    drawPixelBlock(-5, 3, 3, 3, "#FFFFFF");
    drawPixelBlock(2, 3, 3, 3, "#FFFFFF");

    // Small expired label
    ctx.fillStyle = "#FFF0FF";
    ctx.font = "bold 5px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("EXPIRED", 0, 10);
}


// ==========================================
// DRAW ALL TARGETS
// ==========================================

function drawTargets() {
    targets.forEach((target) => {
        ctx.save();

        ctx.translate(target.x, target.y);
        ctx.scale(2, 2);

        // Draw temporary spawn glow
        if (target.spawnGlowRemaining > 0) {
            const glowOpacity = target.spawnGlowRemaining / 450;

            ctx.save();

            ctx.globalAlpha = glowOpacity * 0.3;
            ctx.shadowColor = target.type.color;
            ctx.shadowBlur = 18;

            ctx.beginPath();

            let glowRadius = target.radius * 0.8;

            if (
                target.type.label === "VOUCHER" ||
                target.type.label === "EXPIRED" ||
                target.type.label === "SALE"
            ) {
                glowRadius *= 0.75;
            }

            ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);

            ctx.fillStyle = target.type.color;
            ctx.fill();

            ctx.restore();
        }

        if (target.type.label === "SALE") {
            drawPixelSaleTag();

        } else if (target.type.label === "COIN") {
            drawPixelCoinTarget();

        } else if (target.type.label === "VOUCHER") {
            drawPixelVoucher();

        } else if (target.type.label === "EXPIRED") {
            drawPixelExpiredCoupon();
        }

        ctx.restore();
    });
}

function createPixelParticles(x, y, color) {
    for (let i = 0; i < 8; i++) {
        particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 5,
            vy: (Math.random() - 0.5) * 5,
            size: Math.random() * 3 + 2,
            color: color,
            life: 30
        });
    }
}

function updateAndDrawParticles() {
    particles.forEach((particle, index) => {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.life--;

        ctx.fillStyle = particle.color;
        ctx.fillRect(
            particle.x,
            particle.y,
            particle.size,
            particle.size
        );

        if (particle.life <= 0) {
            particles.splice(index, 1);
        }
    });
}

function updateAndDrawFloatingTexts() {
    floatingTexts.forEach((text, index) => {
        // Move the text upward
        text.y -= 0.7;

        // Reduce its remaining lifespan
        text.life--;

        // Make the text gradually transparent
        ctx.globalAlpha = text.life / 45;

        ctx.font = "bold 22px monospace";
        ctx.textAlign = "center";
        ctx.lineJoin = "round";

        // Draw dark outline
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#65418D";
        ctx.strokeText(text.text, text.x, text.y);

        // Draw colored text
        ctx.fillStyle = text.color;
        ctx.fillText(text.text, text.x, text.y);

        // Restore normal opacity
        ctx.globalAlpha = 1;

        // Remove text when its lifespan ends
        if (text.life <= 0) {
            floatingTexts.splice(index, 1);
        }
    });
}

// Draw custom crosshair
function drawCrosshair() {
    ctx.beginPath();

    ctx.arc(
        crosshair.x,
        crosshair.y,
        15,
        0,
        Math.PI * 2
    );

    ctx.strokeStyle = "#FFD45C";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#FFD45C";
    ctx.shadowBlur = 5;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();

    ctx.moveTo(crosshair.x - 19, crosshair.y);
    ctx.lineTo(crosshair.x + 19, crosshair.y);

    ctx.moveTo(crosshair.x, crosshair.y - 19);
    ctx.lineTo(crosshair.x, crosshair.y + 19);

    ctx.strokeStyle = "#FFD45C";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();

    ctx.arc(
        crosshair.x,
        crosshair.y,
        3,
        0,
        Math.PI * 2
    );

    ctx.fillStyle = "#FFD45C";
    ctx.fill();
}

function drawScreenFlash() {
    if (screenFlashTimer > 0) {
        ctx.fillStyle = screenFlashColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

function drawArcadeAwning() {
    const scale = gameLayout.scale;

    const stripeWidth = 75 * scale;
    const awningHeight = 65 * scale;
    const pixelSize = 9 * scale;

    const colors = [
        {
            base: "#6B3B9A",
            highlight: "#9B6BC4",
            shadow: "#40235F"
        },
        {
            base: "#D99A32",
            highlight: "#FFD45C",
            shadow: "#94601F"
        }
    ];

    let stripeIndex = 0;

    for (let x = 0; x < canvas.width; x += stripeWidth) {
        const colorIndex = stripeIndex % 2;
        const stripe = colors[colorIndex];

        stripeIndex++;

        // Base stripe
        ctx.fillStyle = stripe.base;
        ctx.fillRect(x, 0, stripeWidth, awningHeight);

        // Highlight on the left
        ctx.fillStyle = stripe.highlight;
        ctx.fillRect(x, 0, 12 * scale, awningHeight);

        // Shadow on the right
        ctx.fillStyle = stripe.shadow;
        ctx.fillRect(x + stripeWidth - 12 * scale, 0, 12 * scale, awningHeight);

        
        // Draw solid pixelated scalloped edge
        const centerX = x + stripeWidth / 2;

        const pixelSteps = [
            { offset: -32, width: 64 },
            { offset: -32, width: 64 },
            { offset: -24, width: 48 },
            { offset: -24, width: 48 },
            { offset: -16, width: 32 },
            { offset: -16, width: 32 },
            { offset: -8, width: 16 }
        ];

        pixelSteps.forEach((step, index) => {
            const scallopX = centerX + step.offset * scale;
            const scallopY = awningHeight - scale + index * (pixelSize - scale);

            ctx.fillStyle = stripe.base;

            // Slight overlap prevents gaps between rows
            ctx.fillRect(
                scallopX,
                scallopY,
                step.width * scale,
                pixelSize + scale
            );

            // Highlight
            ctx.fillStyle = stripe.highlight;
            ctx.fillRect(
                scallopX,
                scallopY,
                8 * scale,
                pixelSize + scale
            );

            // Shadow
            ctx.fillStyle = stripe.shadow;
            ctx.fillRect(
                scallopX + (step.width - 8) * scale,
                scallopY,
                8 * scale,
                pixelSize + scale
            );
        });

    }

}

function drawBoothBackWall() {
    const scale = gameLayout.scale;
    const width = gameLayout.width;
    const height = gameLayout.height;

    // Main back wall
    ctx.fillStyle = "#21152F";
    ctx.fillRect(
        20 * scale,
        85 * scale,
        width - 40 * scale,
        height - 105 * scale
    );

    // Outer border
    ctx.strokeStyle = "#594071";
    ctx.lineWidth = 5 * scale;
    ctx.strokeRect(
        20 * scale,
        85 * scale,
        width - 40 * scale,
        height - 105 * scale
    );

    // Horizontal wooden panel details
    ctx.strokeStyle = "#382449";
    ctx.lineWidth = 3 * scale;

    for (let y = 160 * scale; y < height - 20 * scale; y += 75 * scale) {
        ctx.beginPath();
        ctx.moveTo(25 * scale, y);
        ctx.lineTo(width - 25 * scale, y);
        ctx.stroke();
    }

    // Gold decorative trim
    ctx.fillStyle = "#A87936";
    ctx.fillRect(
        20 * scale,
        85 * scale,
        width - 40 * scale,
        4 * scale
    );
}

function drawBoothFrame() {
    const scale = gameLayout.scale;
    const width = gameLayout.width;
    const height = gameLayout.height;

    // Left side support
    ctx.fillStyle = "#382449";
    ctx.fillRect(0, 85 * scale, 22 * scale, height - 85 * scale);

    // Right side support
    ctx.fillRect(
        width - 22 * scale,
        85 * scale,
        22 * scale,
        height - 85 * scale
    );

    // Gold edges on side supports
    ctx.fillStyle = "#A87936";
    ctx.fillRect(18 * scale, 85 * scale, 4 * scale, height - 85 * scale);
    ctx.fillRect(
        width - 22 * scale,
        85 * scale,
        4 * scale,
        height - 85 * scale
    );

    // Bottom counter
    ctx.fillStyle = "#30203D";
    ctx.fillRect(
        0,
        height - 35 * scale,
        width,
        35 * scale
    );

    // Counter's gold upper trim
    ctx.fillStyle = "#A87936";
    ctx.fillRect(
        0,
        height - 38 * scale,
        width,
        4 * scale
    );

    // Decorative counter lines
    ctx.strokeStyle = "#594071";
    ctx.lineWidth = 2 * scale;

    ctx.beginPath();
    ctx.moveTo(0, height - 18 * scale);
    ctx.lineTo(width, height - 18 * scale);
    ctx.stroke();
}


function drawCarnivalLights() {
    const scale = gameLayout.scale;

    const lightSize = 8 * scale;
    const spacing = 30 * scale;

    const lightColors = [
        "#FFD45C",
        "#E879F9",
        "#EC4899"
    ];

    // Lights along the left and right sides
    for (
        let y = 105 * scale;
        y < gameLayout.height - 55 * scale;
        y += spacing
    ) {
        const colorIndex =
            Math.floor(y / spacing) % lightColors.length;

        ctx.fillStyle = lightColors[colorIndex];

        // Left lights
        ctx.fillRect(30 * scale, y, lightSize, lightSize);

        // Right lights
        ctx.fillRect(
            gameLayout.width - 38 * scale,
            y,
            lightSize,
            lightSize
        );
    }

    // Lights along the bottom counter
    for (
        let x = 55 * scale;
        x < gameLayout.width - 55 * scale;
        x += spacing
    ) {
        const colorIndex =
            Math.floor(x / spacing) % lightColors.length;

        ctx.fillStyle = lightColors[colorIndex];

        ctx.fillRect(
            x,
            gameLayout.height - 28 * scale,
            lightSize,
            lightSize
        );
    }
}


// Draw the game area
function drawGame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw dark purple background
    ctx.fillStyle = "#160D25";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw booth back wall
    drawBoothBackWall();

    // Draw side supports and bottom counter
    drawBoothFrame();

    // Draw carnival lights
    drawCarnivalLights();
    
    // Draw carnival-style awning
    drawArcadeAwning();

    drawTargets();
    updateAndDrawParticles();
    updateAndDrawFloatingTexts();
    drawCrosshair();

    drawScreenFlash();
}



// Main game loop
function gameLoop(timestamp) {
    if (!isRunning) return;

    // Calculate time passed since the previous frame
    if (lastFrameTime === null) {
        lastFrameTime = timestamp;
    }

    const deltaTime = timestamp - lastFrameTime;
    lastFrameTime = timestamp;

    // Update screen flash timer
    if (screenFlashTimer > 0) {
        screenFlashTimer -= deltaTime;

        if (screenFlashTimer <= 0) {
            screenFlashTimer = 0;
            screenFlashColor = null;
        }
    }

    // Update countdown and timed arcade events.
    const elapsedSeconds = deltaTime / 1000;
    gameElapsed += elapsedSeconds;
    timeRemaining -= elapsedSeconds;

    if (eventTimeLeft > 0) {
        eventTimeLeft -= elapsedSeconds;
        if (eventTimeLeft <= 0) {
            eventTimeLeft = 0;
            doubleDiscountActive = false;
            if (window.CartcadeGameEvent) CartcadeGameEvent("DOUBLE DISCOUNT ENDED!");
        }
    } else if (gameElapsed >= nextEventAt) {
        doubleDiscountActive = true;
        eventTimeLeft = 6;
        nextEventAt = gameElapsed + 14;
        if (window.CartcadeGameEvent) CartcadeGameEvent("DOUBLE DISCOUNT! POSITIVE TARGETS GIVE DOUBLE POINTS!");
    }

    if (timeRemaining <= 0) {
        endGame();
        return;
    }

    // Get current difficulty
    const difficulty = getDifficulty();

    // Spawn targets according to current difficulty
    spawnTimer += deltaTime;

    if (
        spawnTimer >= difficulty.spawnInterval &&
        targets.length < difficulty.maxTargets
    ) {
        spawnTarget();
        spawnTimer = 0;
    }

    // Update and draw
    updateTargets(deltaTime);
    updateStats();
    drawGame();

    animationFrameId = requestAnimationFrame(gameLoop);
}

window.CartcadePause && window.CartcadePause.register({
    isActive: function () { return isRunning; },
    pause: function () {
        isRunning = false;
        if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    },
    resume: function () {
        isRunning = true;
        lastFrameTime = null;
        animationFrameId = requestAnimationFrame(gameLoop);
    },
    restart: startGame,
    mainMenu: function () { window.location.href = "games.html"; }
});

// Button event listeners
startButton.addEventListener("click", startGame);
playAgainButton.addEventListener("click", startGame);
mainMenuButton.addEventListener("click", () => {
    window.location.href = "games.html";
});

// Initial setup
updateStats();
drawGame();
