// ==========================================
// CARTCADE - CUTE PIXEL COIN CATCHER
// ==========================================
// GAME SETTINGS
const GAME_DURATION = 20;
const SPAWN_INTERVAL = 0.72;
// HTML ELEMENTS
const canvas = document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;
const timerDisplay = document.getElementById("timerDisplay");
const scoreDisplay = document.getElementById("scoreDisplay");
const rewardDisplay = document.getElementById("rewardDisplay");
const gameOverlay = document.getElementById("gameOverlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const startButton = document.getElementById("startButton");
const gameInstructions = document.getElementById("gameInstructions");
const moveLeftButton = document.getElementById("moveLeftButton");
const moveRightButton = document.getElementById("moveRightButton");
// CHECK THAT THE GAME ELEMENTS EXIST
if (!canvas ||
    !ctx ||
    !timerDisplay ||
    !scoreDisplay ||
    !rewardDisplay ||
    !gameOverlay ||
    !overlayTitle ||
    !overlayMessage ||
    !startButton ||
    !gameInstructions) {
    console.error("Cartcade: Required game elements are missing.");
    throw new Error("Please check games.html and its element IDs.");
}
// ==========================================
// GAME VARIABLES
// ==========================================
let screenWidth = window.innerWidth;
let screenHeight = window.innerHeight;
let gameState = "ready";
let score = 0;
let timeLeft = GAME_DURATION;
let spawnTimer = 0;
let lastTime = 0;
let animationId = null;
let items = [];
let stars = [];
let gameOverReason = null;
let nextTimeBonusScore = 20;
let gameElapsed = 0;
let nextEventAt = 8;
let eventTimeLeft = 0;
let activeEvent = "";
let eventNumber = 0;
// ==========================================
// PLAYER
// ==========================================
let player = {
    x: 0,
    y: 0,
    speed: 480,
    direction: 0,
    facing: 1,
    animation: 0,
    catchTimer: 0
};
// KEYBOARD CONTROLS
let keys = {
    left: false,
    right: false
};
// CATCH ANIMATION
let catchParticles = [];
let catchMessage = null;
// BREAK ANIMATION
let breakParticles = [];
let breakTime = 0;
// ==========================================
// RESIZE CANVAS
// ==========================================
function resizeCanvas() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    screenWidth = window.innerWidth;
    screenHeight = window.innerHeight;
    canvas.width = screenWidth * pixelRatio;
    canvas.height = screenHeight * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingEnabled = false;
    player.x = Math.max(55, Math.min(player.x || screenWidth / 2, screenWidth - 55));
    player.y = screenHeight - 90;
    // Create a few subtle stars
    stars = [];
    for (let i = 0; i < 20; i++) {
        stars.push({
            x: Math.random() * screenWidth,
            y: Math.random() * screenHeight,
            size: 2,
            opacity: Math.random() * 0.25 + 0.1
        });
    }
    drawGame();
}
// ==========================================
// DRAW BACKGROUND
// ==========================================
function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, screenHeight);
    gradient.addColorStop(0, "#170D1C");
    gradient.addColorStop(0.7, "#2A142A");
    gradient.addColorStop(1, "#40203A");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, screenWidth, screenHeight);
    // Subtle stars
    for (let star of stars) {
        ctx.globalAlpha = star.opacity;
        ctx.fillStyle = "#fff7e9";
        ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
    // Ground
    ctx.fillStyle = "#2A142A";
    ctx.fillRect(0, screenHeight - 55, screenWidth, 55);
    // Ground highlight
    ctx.fillStyle = "#A94F7B";
    ctx.fillRect(0, screenHeight - 55, screenWidth, 7);
}
// ==========================================
// PIXEL DRAWING HELPER
// ==========================================
function pixel(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
}
// ==========================================
// DRAW PIGGY BANK (SEAMLESSLY EMBEDDED EARS)
// ==========================================
function drawPlayer() {
    // Catch animation progress
    let catchProgress = 0;
    if (player.catchTimer > 0) {
        catchProgress = 1 - player.catchTimer / 0.38;
    }
    const catchBounce = player.catchTimer > 0
        ? Math.sin(catchProgress * Math.PI)
        : 0;
    // Walking bounce & movement check
    const isMoving = keys.left !== keys.right;
    const walkingBounce = isMoving ? Math.sin(player.animation * 2) * 1.8 : Math.sin(player.animation) * 0.8;
    // Leg stride animation offset (alternates legs while moving)
    const legOffset = isMoving ? Math.sin(player.animation * 2) * 3 : 0;
    // Squash and stretch
    const scaleX = 1 + catchBounce * 0.14;
    const scaleY = 1 - catchBounce * 0.1;
    const jump = catchBounce * 10;
    // --- CLEAN, NATURAL DROP SHADOW ---
    ctx.fillStyle = "rgba(40, 27, 63, 0.35)";
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 49, 38, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(player.x, player.y + walkingBounce - jump);
    // Face last direction
    ctx.scale(player.facing * scaleX, scaleY);
    ctx.rotate(player.direction * 0.04);
    // Pixel-art scale
    ctx.scale(4, 4);
    // --- 1. ADORABLE CURLY TAIL ---
    pixel(-13, -3, 2, 2, "#9f4d73");
    pixel(-15, -5, 2, 2, "#9f4d73");
    pixel(-13, -7, 2, 2, "#9f4d73");
    // --- 2. BACK LEGS (ANIMATED STRIDE) ---
    pixel(-7 - Math.round(legOffset), 9, 4, 4, "#713d63");
    pixel(3 + Math.round(legOffset), 9, 4, 4, "#713d63");
    // --- 3. SUPER ROUND CHIBI BODY & OUTLINE ---
    pixel(-11, -7, 22, 15, "#9f4d73");
    pixel(-10, -6, 20, 13, "#f18ab1");
    // Soft top highlight & bottom shadow
    pixel(-8, -6, 12, 2, "#ffd0df");
    pixel(-10, 5, 20, 2, "#db6f9b");
    // --- 4. SEAMLESSLY EMBEDDED EARS (No dividing bottom line) ---
    // Back ear outline & inner shade (merged into body top)
    pixel(1, -10, 3, 3, "#5a3048");
    pixel(2, -9, 1, 2, "#a05477");
    // Front ear outline & inner shade (merged into body top)
    pixel(3, -11, 4, 4, "#713d63");
    pixel(4, -10, 2, 3, "#f7b0cc");
    // --- 5. EMBEDDED COIN SLIT ---
    pixel(-3, -7, 6, 1, "#402338");
    pixel(-2, -7, 4, 1, "#170f20");
    pixel(-2.5, -6, 5, 1, "#402338");
    // --- 6. FRONT LEGS & VISIBLE FEET (Touch the platform) ---
    pixel(-6 + Math.round(legOffset), 9, 4, 4, "#713d63");
    pixel(-5 + Math.round(legOffset), 11, 2, 2, "#c9c4dc");
    pixel(4 - Math.round(legOffset), 9, 4, 4, "#713d63");
    pixel(5 - Math.round(legOffset), 11, 2, 2, "#c9c4dc");
    // --- 7. BIG SHINY ANIME EYES ---
    pixel(3, -4, 4, 5, "#382a45");
    pixel(5, -3, 2, 3, "#ffffff"); // Main eye sparkle
    pixel(3, -2, 1, 1, "#ffffff"); // Secondary sparkle
    // --- 8. BIG BLUSHING CHEEKS ---
    pixel(2, 1, 5, 3, "#f8b1cb");
    pixel(3, 2, 3, 1, "#ffffff");
    // --- 9. CUTE ROUND SNOUT ---
    pixel(8, -2, 6, 6, "#9f4d73");
    pixel(9, -1, 4, 4, "#ffd0df");
    // Tiny nostrils
    pixel(10, 1, 1, 2, "#9f4d73");
    pixel(12, 1, 1, 2, "#9f4d73");
    ctx.restore();
}
// ==========================================
// UNIFIED GOLD COIN WITH LOGO-STYLE OFFSET SHADOW
// ==========================================
function drawPixelCoin(x, y) {
    ctx.save();
    ctx.translate(x, y);
    // Scale up to match the item's scale (4.0)
    ctx.scale(4.0, 4.0);
    // Subtle offset pixel shadow (matches logo drop-shadow style)
    pixel(-1, -2, 4, 6, "rgba(48, 36, 67, 0.45)");
    pixel(-2, 0, 6, 2, "rgba(48, 36, 67, 0.45)");
    // Main vertical gold block
    pixel(-2, -3, 4, 6, "#FFC857");
    // Extended horizontal bar across the middle
    pixel(-3, -1, 6, 2, "#FFC857");
    // Bright inner vertical highlight / shine
    pixel(-1, -2, 2, 4, "#FFF0A8");
    ctx.restore();
}
// ==========================================
// HAMMER WITH CLEAN SILHOUETTE DROP SHADOW
// ==========================================
function drawPixelHammer(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.7, 1.7);
    // --- CLEAN SILHOUETTE DROP SHADOW (Shifted down & right) ---
    // Handle shadow
    pixel(-1, -16, 4, 14, "rgba(48, 36, 67, 0.45)");
    // Head shadow
    pixel(-13, -3, 28, 16, "rgba(48, 36, 67, 0.45)");
    // --- HANDLE (Extending upward) ---
    pixel(-2, -18, 4, 14, "#28213f");
    pixel(-1, -17, 2, 12, "#775046");
    pixel(0, -15, 1, 8, "#d89d77");
    // --- HEAVY STEEL HAMMER HEAD (Facing down at the bottom) ---
    pixel(-14, -5, 28, 16, "#17172e");
    pixel(-13, -4, 26, 14, "#49416e");
    pixel(-12, -3, 24, 3, "#28213f");
    pixel(-11, -2, 22, 1, "#776493");
    pixel(-14, 6, 28, 3, "#28213f");
    pixel(-13, 7, 26, 2, "#c9c4dc");
    pixel(-9, 8, 16, 1, "#fff8fa");
    pixel(-15, -2, 2, 9, "#c9c4dc");
    pixel(13, -2, 2, 9, "#776493");
    ctx.restore();
}
// ==========================================
// DRAW FALLING ITEMS
// ==========================================
function drawItems() {
    for (let item of items) {
        ctx.save();
        ctx.translate(item.x, item.y);
        if (item.scale < 1) {
            ctx.scale(item.scale, item.scale);
        }
        if (item.type === "coin") {
            drawPixelCoin(0, 0);
        }
        else if (item.type === "golden") {
            ctx.shadowColor = "#fff0a8";
            ctx.shadowBlur = 15;
            drawPixelCoin(0, 0);
            ctx.shadowBlur = 0;
            pixel(-3, -3, 6, 6, "#fff0a8");
        }
        else {
            drawPixelHammer(0, 0);
        }
        ctx.restore();
    }
    drawGroundParticles();
}
// ==========================================
// COIN CATCH EFFECT
// ==========================================
function createCatchEffect(x, y, points) {
    // Make pig jump
    player.catchTimer = 0.38;
    // Floating +1
    catchMessage = {
        x: player.x,
        y: player.y - 65,
        life: 0.65,
        text: "+" + points
    };
    // Create small sparkles
    catchParticles = [];
    for (let i = 0; i < 7; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 45 + Math.random() * 75;
        catchParticles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 30,
            life: 0.35 + Math.random() * 0.15,
            size: 3 + Math.random() * 3,
            color: Math.random() < 0.5
                ? "#fff0a6"
                : "#ffd0df"
        });
    }
}
// ==========================================
// UPDATE CATCH ANIMATION
// ==========================================
function updateCatchEffects(deltaTime) {
    if (player.catchTimer > 0) {
        player.catchTimer = Math.max(0, player.catchTimer - deltaTime);
    }
    // Floating score
    if (catchMessage !== null) {
        catchMessage.y -= 35 * deltaTime;
        catchMessage.life -= deltaTime;
        if (catchMessage.life <= 0) {
            catchMessage = null;
        }
    }
    // Sparkles
    for (let i = catchParticles.length - 1; i >= 0; i--) {
        const particle = catchParticles[i];
        particle.x += particle.vx * deltaTime;
        particle.y += particle.vy * deltaTime;
        particle.life -= deltaTime;
        if (particle.life <= 0) {
            catchParticles.splice(i, 1);
        }
    }
}
// ==========================================
// DRAW CATCH EFFECTS
// ==========================================
function drawCatchEffects() {
    // Sparkle particles
    for (let particle of catchParticles) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, particle.life * 3);
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
        ctx.fillRect(particle.x - particle.size, particle.y + particle.size / 2, particle.size * 3, 2);
        ctx.restore();
    }
    // Floating +1
    if (catchMessage !== null) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, catchMessage.life * 3);
        ctx.font = "bold 21px monospace";
        ctx.textAlign = "center";
        ctx.strokeStyle = "#9e5d79";
        ctx.lineWidth = 4;
        ctx.strokeText(catchMessage.text, catchMessage.x, catchMessage.y);
        ctx.fillStyle = "#fff1a8";
        ctx.fillText(catchMessage.text, catchMessage.x, catchMessage.y);
        ctx.restore();
    }
    ctx.globalAlpha = 1;
}
// ==========================================
// CREATE BREAK ANIMATION
// ==========================================
function createBreakAnimation() {
    breakParticles = [];
    breakTime = 0;
    const colors = [
        "#f39abb",
        "#df7fa9",
        "#ffc857",
        "#fff0a6",
        "#ffffff"
    ];
    for (let i = 0; i < 25; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 100 + Math.random() * 300;
        breakParticles.push({
            x: player.x + (Math.random() - 0.5) * 35,
            y: player.y + (Math.random() - 0.5) * 25,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 100,
            size: 5 + Math.random() * 9,
            rotation: Math.random() * Math.PI,
            spin: (Math.random() - 0.5) * 10,
            color: colors[Math.floor(Math.random() * colors.length)],
            type: Math.random() < 0.25 ? "coin" : "fragment"
        });
    }
}
// ==========================================
// UPDATE BREAK ANIMATION
// ==========================================
function updateBreakAnimation(deltaTime) {
    breakTime += deltaTime;
    for (let particle of breakParticles) {
        particle.x += particle.vx * deltaTime;
        particle.y += particle.vy * deltaTime;
        particle.vy += 450 * deltaTime;
        particle.rotation += particle.spin * deltaTime;
    }
}
// ==========================================
// DRAW BREAK ANIMATION
// ==========================================
function drawBreakAnimation() {
    // Shake Piggy before breaking
    if (breakTime < 0.2) {
        const originalX = player.x;
        player.x += Math.sin(breakTime * 90) * 7;
        drawPlayer();
        player.x = originalX;
        // Crack on the pig
        ctx.save();
        ctx.strokeStyle = "#88466d";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(player.x + 7, player.y - 20);
        ctx.lineTo(player.x - 4, player.y - 5);
        ctx.lineTo(player.x + 5, player.y + 3);
        ctx.stroke();
        ctx.restore();
    }
    // Flying fragments
    for (let particle of breakParticles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - breakTime / 0.9);
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.rotation);
        if (particle.type === "coin") {
            drawPixelCoin(0, 0);
        }
        else {
            ctx.fillStyle = particle.color;
            ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size);
        }
        ctx.restore();
    }
    ctx.globalAlpha = 1;
}
// ==========================================
// DRAW EVERYTHING
// ==========================================
function drawGame() {
    drawBackground();
    drawItems();
    if (gameState === "playing" ||
        gameState === "ready" ||
        (gameState === "over" &&
            gameOverReason === "time")) {
        drawPlayer();
    }
    if (gameState === "breaking") {
        drawBreakAnimation();
    }
    if (gameState !== "breaking") {
        drawCatchEffects();
    }
}
// ==========================================
// SPAWN ITEMS
// ==========================================
function getPiggyDifficultyTier() {
    return Math.min(4, Math.floor(score / 18));
}
function updatePiggyEvents(deltaTime) {
    gameElapsed += deltaTime;
    if (eventTimeLeft > 0) {
        eventTimeLeft -= deltaTime;
        if (eventTimeLeft <= 0) {
            eventTimeLeft = 0;
            activeEvent = "";
            if (window.CartcadeGameEvent)
                CartcadeGameEvent("EVENT COMPLETE! GET READY...");
        }
    }
    else if (gameElapsed >= nextEventAt) {
        activeEvent = eventNumber % 2 === 0 ? "coin" : "hammer";
        eventNumber++;
        eventTimeLeft = 5;
        nextEventAt = gameElapsed + 13;
        if (window.CartcadeGameEvent) {
            CartcadeGameEvent(activeEvent === "coin"
                ? "COIN RUSH! COINS ARE WORTH DOUBLE!"
                : "HAMMER RUSH! WATCH OUT FOR MORE HAMMERS!");
        }
    }
}
function spawnItem() {
    const tier = getPiggyDifficultyTier();
    const goldenChance = activeEvent === "coin" ? 0.18 : 0.07;
    const hammerChance = Math.min(0.34, 0.17 + tier * 0.03 + (activeEvent === "hammer" ? 0.10 : 0));
    const roll = Math.random();
    let itemType = "coin";
    if (roll < goldenChance)
        itemType = "golden";
    else if (roll > 1 - hammerChance)
        itemType = "hammer";
    items.push({
        x: Math.random() * (screenWidth - 60) + 30,
        y: -30,
        speed: 185 + tier * 18 + Math.random() * 90,
        type: itemType,
        scale: 0.2,
        spawnTimer: 0.25
    });
}
// ==========================================
// MOVE PLAYER
// ==========================================
function movePlayer(deltaTime) {
    player.direction = 0;
    if (keys.left && !keys.right) {
        player.x -= player.speed * deltaTime;
        player.direction = -1;
        player.facing = -1;
    }
    if (keys.right && !keys.left) {
        player.x += player.speed * deltaTime;
        player.direction = 1;
        player.facing = 1;
    }
    player.animation += deltaTime * 7;
    // Stay inside screen
    player.x = Math.max(55, Math.min(screenWidth - 55, player.x));
}
// ==========================================
// UPDATE ITEMS AND COLLISIONS
// ==========================================
function updateItems(deltaTime) {
    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        item.y += item.speed * deltaTime;
        // Handle spawn scaling
        if (item.spawnTimer > 0) {
            item.spawnTimer -= deltaTime;
            item.scale = Math.min(1, 1 - (item.spawnTimer / 0.25));
        }
        else {
            item.scale = 1;
        }
        // Check if item hits the ground
        if (item.y > screenHeight - 65) {
            createGroundPuff(item.x, screenHeight - 55, item.type);
            items.splice(i, 1);
            continue;
        }
        // Check collision with pig
        const hitX = Math.abs(player.x - item.x) < 42;
        const hitY = Math.abs(player.y - item.y) < 38;
        if (hitX && hitY) {
            if (item.type === "coin" || item.type === "golden") {
                let catchPoints = item.type === "golden" ? 5 : 1;
                if (activeEvent === "coin")
                    catchPoints *= 2;
                score += catchPoints;
                if (window.CartcadeAudio)
                    CartcadeAudio.play("coin");
                createCatchEffect(item.x, item.y, catchPoints);
                if (item.type === "golden" && window.CartcadeGameEvent) {
                    CartcadeGameEvent("GOLDEN COIN! +" + catchPoints + " POINTS!");
                }
                while (score >= nextTimeBonusScore) {
                    const tier = getPiggyDifficultyTier();
                    const extraTime = Math.max(1, 3 - tier);
                    timeLeft += extraTime;
                    nextTimeBonusScore += 22 + tier * 10;
                    if (window.CartcadeGameEvent)
                        CartcadeGameEvent("PIGGY MILESTONE! +" + extraTime + " SECONDS");
                }
                items.splice(i, 1);
                updateHUD();
            }
            else {
                if (window.CartcadeAudio)
                    CartcadeAudio.play("hit");
                beginBreak();
                return;
            }
        }
    }
}
let groundParticles = [];
function createGroundPuff(x, y, type) {
    const color = type === "golden" ? "#fff0a8" : (type === "coin" ? "#ffc857" : "#b7b0d1");
    for (let i = 0; i < 4; i++) {
        groundParticles.push({
            x: x + (Math.random() - 0.5) * 20,
            y: y,
            vx: (Math.random() - 0.5) * 40,
            vy: -20 - Math.random() * 30,
            size: 3 + Math.random() * 3,
            life: 0.3,
            color: color
        });
    }
}
function updateGroundParticles(deltaTime) {
    for (let i = groundParticles.length - 1; i >= 0; i--) {
        let p = groundParticles[i];
        p.x += p.vx * deltaTime;
        p.y += p.vy * deltaTime;
        p.life -= deltaTime;
        if (p.life <= 0) {
            groundParticles.splice(i, 1);
        }
    }
}
function drawGroundParticles() {
    for (let p of groundParticles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / 0.3);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        ctx.restore();
    }
}
// ==========================================
// UPDATE HUD
// ==========================================
function updateHUD() {
    timerDisplay.textContent = Math.ceil(timeLeft);
    scoreDisplay.textContent = score;
    rewardDisplay.textContent = Math.floor(score / 5);
}
// ==========================================
// BEGIN BREAK
// ==========================================
function beginBreak() {
    if (gameState !== "playing") {
        return;
    }
    gameState = "breaking";
    keys.left = false;
    keys.right = false;
    catchParticles = [];
    catchMessage = null;
    createBreakAnimation();
}
// ==========================================
// SAVE REWARDS
// ==========================================
function saveRewards() {
    const earnedCoins = Math.floor(score / 5);
    const result = CartCade.awardCoins(earnedCoins, {
        game: "PIGGY'S COIN CATCHER",
        activity: "PIGGY'S COIN CATCHER",
        score: score
    });
    return {
        earnedCoins: result.earnedCoins,
        totalCoins: result.balance
    };
}
// ==========================================
// END THE GAME
// ==========================================
function endGame(reason) {
    if (gameState !== "playing" && gameState !== "breaking") {
        return;
    }
    gameState = "over";
    gameOverReason = reason || "time";
    keys.left = false;
    keys.right = false;
    const rewards = saveRewards();
    if (gameOverReason === "hammer") {
        overlayTitle.textContent = "PIGGY GOT BONKED!";
        overlayMessage.textContent = "FINAL SCORE: " + score + "\n" +
            "SHOP COINS EARNED: " + rewards.earnedCoins + "\n" +
            "TOTAL BALANCE: " + rewards.totalCoins;
    }
    else {
        overlayTitle.textContent = "TIME'S UP!";
        overlayMessage.textContent = "FINAL SCORE: " + score + "\n" +
            "SHOP COINS EARNED: " + rewards.earnedCoins + "\n" +
            "TOTAL BALANCE: " + rewards.totalCoins;
    }
    gameInstructions.hidden = true;
    startButton.textContent = "↻ PLAY AGAIN";
    gameOverlay.hidden = false;
    gameOverlay.style.display = "flex";
    if (window.CartcadeAudio) {
        CartcadeAudio.finishGame();
    }
}
// ==========================================
// START OR RESTART GAME
// ==========================================
function startGame() {
    if (window.CartcadeAudio) {
        CartcadeAudio.startMusic();
        CartcadeAudio.play("start");
    }
    if (animationId !== null) {
        cancelAnimationFrame(animationId);
    }
    gameState = "playing";
    gameOverReason = null;
    gameInstructions.hidden = false;
    startButton.textContent = "▶ START GAME";
    score = 0;
    timeLeft = GAME_DURATION;
    nextTimeBonusScore = 20;
    gameElapsed = 0;
    nextEventAt = 8;
    eventTimeLeft = 0;
    activeEvent = "";
    eventNumber = 0;
    spawnTimer = 0;
    lastTime = 0;
    items = [];
    catchParticles = [];
    catchMessage = null;
    breakParticles = [];
    breakTime = 0;
    // Reset Piggy
    player.x = screenWidth / 2;
    player.y = screenHeight - 105;
    player.direction = 0;
    player.facing = 1;
    player.animation = 0;
    player.catchTimer = 0;
    keys.left = false;
    keys.right = false;
    // Bulletproof overlay fix
    gameOverlay.hidden = true;
    gameOverlay.style.display = "none";
    updateHUD();
    drawGame();
    animationId = requestAnimationFrame(gameLoop);
}
// ==========================================
// MAIN GAME LOOP
// ==========================================
function gameLoop(timestamp) {
    if (gameState !== "playing" &&
        gameState !== "breaking") {
        animationId = null;
        return;
    }
    let deltaTime = 0;
    if (lastTime !== 0) {
        deltaTime = Math.min((timestamp - lastTime) / 1000, 0.05);
    }
    lastTime = timestamp;
    // NORMAL GAMEPLAY
    if (gameState === "playing") {
        timeLeft = Math.max(0, timeLeft - deltaTime);
        // The spawn rate and item mix become harder as the score grows.
        updatePiggyEvents(deltaTime);
        spawnTimer += deltaTime;
        const currentSpawnInterval = Math.max(0.50, SPAWN_INTERVAL - getPiggyDifficultyTier() * 0.055);
        while (spawnTimer >= currentSpawnInterval) {
            spawnItem();
            spawnTimer -= currentSpawnInterval;
        }
        movePlayer(deltaTime);
        updateItems(deltaTime);
        updateCatchEffects(deltaTime);
        if (gameState === "playing" &&
            timeLeft <= 0) {
            endGame("time");
        }
    }
    // BREAK ANIMATION
    if (gameState === "breaking") {
        updateBreakAnimation(deltaTime);
    }
    // Draw everything
    drawGame();
    updateHUD();
    // Finish break animation
    if (gameState === "breaking" &&
        breakTime >= 0.9) {
        endGame("hammer");
    }
    // Continue game
    if (gameState === "playing" ||
        gameState === "breaking") {
        animationId = requestAnimationFrame(gameLoop);
    }
    else {
        animationId = null;
    }
}
// ==========================================
// KEYBOARD CONTROLS
// ==========================================
document.addEventListener("keydown", function (event) {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" ||
        key === "arrowright") {
        event.preventDefault();
    }
    if (gameState !== "playing") {
        return;
    }
    if (key === "arrowleft" || key === "a") {
        keys.left = true;
    }
    if (key === "arrowright" || key === "d") {
        keys.right = true;
    }
});
document.addEventListener("keyup", function (event) {
    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") {
        keys.left = false;
    }
    if (key === "arrowright" || key === "d") {
        keys.right = false;
    }
});
// Mobile touch controls use the same left/right movement flags as the keyboard.
function connectTouchControl(button, direction) {
    if (!button) {
        return;
    }
    button.addEventListener("pointerdown", function (event) {
        event.preventDefault();
        if (gameState !== "playing") {
            return;
        }
        keys[direction] = true;
        if (button.setPointerCapture) {
            button.setPointerCapture(event.pointerId);
        }
    });
    function stopMoving() {
        keys[direction] = false;
    }
    button.addEventListener("pointerup", stopMoving);
    button.addEventListener("pointercancel", stopMoving);
    button.addEventListener("lostpointercapture", stopMoving);
    button.addEventListener("contextmenu", function (event) {
        event.preventDefault();
    });
}
connectTouchControl(moveLeftButton, "left");
connectTouchControl(moveRightButton, "right");
// Stop movement if browser loses focus
window.addEventListener("blur", function () {
    keys.left = false;
    keys.right = false;
});
// ==========================================
// EVENTS
// ==========================================
window.CartcadePause && window.CartcadePause.register({
    isActive: function () { return gameState === "playing" || gameState === "breaking"; },
    pause: function () {
        window._cartcadePiggyPreviousState = gameState;
        gameState = "paused";
        if (animationId !== null)
            cancelAnimationFrame(animationId);
        animationId = null;
        keys.left = false;
        keys.right = false;
    },
    resume: function () {
        gameState = window._cartcadePiggyPreviousState || "playing";
        lastTime = 0;
        animationId = requestAnimationFrame(gameLoop);
    },
    restart: startGame,
    mainMenu: function () { window.location.href = "games.html"; }
});
startButton.addEventListener("click", startGame);
window.addEventListener("resize", resizeCanvas);
// ==========================================
// INITIALIZE GAME
// ==========================================
resizeCanvas();
updateHUD();
drawGame();
