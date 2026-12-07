"use strict";

const canvas = document.getElementById("gameCanvas");
const ctx = canvas ? canvas.getContext("2d") : null;

const timerDisplay = document.getElementById("timerDisplay");
const heightDisplay = document.getElementById("heightDisplay");
const coinDisplay = document.getElementById("coinDisplay");

const gameOverlay = document.getElementById("gameOverlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");
const gameInstructions = document.getElementById("gameInstructions");
const startButton = document.getElementById("startButton");

const moveLeftButton = document.getElementById("moveLeftButton");
const moveRightButton = document.getElementById("moveRightButton");

if (!canvas || !ctx) {
    throw new Error("Sky Hopper: Game canvas was not found.");
}

const GAME_DURATION = 20;
const STARS_PER_COIN = 5;
const PLATFORM_WIDTH = 100;
const PLATFORM_HEIGHT = 15;
const PLAYER_WIDTH = 42;
const PLAYER_HEIGHT = 48;
const JUMP_DURATION = 380;
const MIN_JUMP_HEIGHT = 95;
const MAX_JUMP_HEIGHT = 120;
const MAX_HORIZONTAL_GAP = 0.32;
const MIN_HORIZONTAL_GAP = 20;
const PLATFORM_CLEARANCE = 18;
const PLATFORMS_AHEAD = 9;
const HAZARD_CHANCE = 0.38;
const ZONE_HEIGHT_INTERVAL = 300;
const ZONE_TRANSITION_DURATION = 1200;
const INPUT_BUFFER_TIME = 500;

let width = window.innerWidth;
let height = window.innerHeight;
let pixelRatio = 1;

let gameRunning = false;
let gameEnded = false;
let animationFrame = null;
let lastFrameTime = 0;
let startTime = 0;
let timeLeft = GAME_DURATION;
let scoreHeight = 0;
let nextTimeBonusHeight = 130;
let nextEventHeight = 180;
let starSurgeUntil = 0;
let pausedAt = 0;
let collectedStars = 0;
let cameraY = 0;

let platforms = [];
let particles = [];
let backgroundStars = [];

let nextPlatformId = 0;
let recentRouteDirections = [];
let bufferedDirection = null;
let bufferedInputTime = 0;
let routeDirection = 1;

let currentZoneIndex = 0;
let previousZoneIndex = 0;
let zoneAnnouncementStart = 0;
let backgroundTransitionStart = 0;

const SPACE_ZONES = [
    {
        name: "COSMIC NEBULA",
        announcement: "ENTERING COSMIC NEBULA!",
        top: "#100522",
        middle: "#241044",
        bottom: "#160B2B",
        glow: "rgba(168,85,247,0.22)"
    },
    {
        name: "DEEP SPACE",
        announcement: "ENTERING DEEP SPACE!",
        top: "#06142E",
        middle: "#102B55",
        bottom: "#09152F",
        glow: "rgba(59,130,246,0.24)"
    },
    {
        name: "COSMIC ICE ZONE",
        announcement: "ENTERING COSMIC ICE ZONE!",
        top: "#052B3A",
        middle: "#075985",
        bottom: "#082F49",
        glow: "rgba(34,211,238,0.24)"
    },
    {
        name: "CELESTIAL GALAXY",
        announcement: "ENTERING CELESTIAL GALAXY!",
        top: "#321507",
        middle: "#78350F",
        bottom: "#2B160C",
        glow: "rgba(251,191,36,0.24)"
    },
    {
        name: "STELLAR DIMENSION",
        announcement: "ENTERING STELLAR DIMENSION!",
        top: "#3B1237",
        middle: "#831843",
        bottom: "#2A1038",
        glow: "rgba(236,72,153,0.25)"
    },
    {
        name: "MYSTERY UNIVERSE",
        announcement: "ENTERING THE MYSTERY UNIVERSE!",
        top: "#090B20",
        middle: "#24205A",
        bottom: "#100D32",
        glow: "rgba(129,140,248,0.26)"
    }
];

const cosmo = {
    x: 0,
    y: 0,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    fromX: 0,
    fromY: 0,
    targetX: 0,
    targetY: 0,
    jumpStart: 0,
    jumping: false,
    falling: false,
    fallVelocity: 0,
    rotation: 0,
    currentPlatformId: null,
    targetPlatformId: null
};

function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * pixelRatio);
    canvas.height = Math.floor(height * pixelRatio);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";

    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    createBackgroundStars();
}

function createBackgroundStars() {
    backgroundStars = [];

    const amount = Math.floor((width * height) / 4000);

    for (let i = 0; i < amount; i++) {
        backgroundStars.push({
            x: Math.random() * width,
            y: Math.random() * height,
            size: Math.random() < 0.5 ? 2 : 3,
            alpha: Math.random() * 0.7 + 0.2,
            phase: Math.random() * Math.PI * 2
        });
    }
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

function hexToRgb(hex) {
    const value = hex.replace("#", "");

    return {
        r: parseInt(value.substring(0, 2), 16),
        g: parseInt(value.substring(2, 4), 16),
        b: parseInt(value.substring(4, 6), 16)
    };
}

function mixHexColors(colorA, colorB, amount) {
    const a = hexToRgb(colorA);
    const b = hexToRgb(colorB);

    const r = Math.round(a.r + (b.r - a.r) * amount);
    const g = Math.round(a.g + (b.g - a.g) * amount);
    const blue = Math.round(a.b + (b.b - a.b) * amount);

    return `rgb(${r}, ${g}, ${blue})`;
}

function getCurrentZoneIndex() {
    return Math.min(
        Math.floor(scoreHeight / ZONE_HEIGHT_INTERVAL),
        SPACE_ZONES.length - 1
    );
}

function updateSpaceZone() {
    const newZoneIndex = getCurrentZoneIndex();

    if (newZoneIndex !== currentZoneIndex) {
        previousZoneIndex = currentZoneIndex;
        currentZoneIndex = newZoneIndex;

        const now = performance.now();
        backgroundTransitionStart = now;
        zoneAnnouncementStart = now;
    }
}

function drawZoneAnnouncement(now) {
    if (!zoneAnnouncementStart) return;

    const elapsed = now - zoneAnnouncementStart;
    const duration = 1900;

    if (elapsed >= duration) return;

    const fadeIn = Math.min(elapsed / 250, 1);
    const fadeOut = Math.min((duration - elapsed) / 450, 1);
    const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
    const zone = SPACE_ZONES[currentZoneIndex];

    ctx.save();
    ctx.globalAlpha = alpha;

    const boxWidth = Math.min(width - 40, 430);
    const boxHeight = 48;
    const boxX = (width - boxWidth) / 2;
    const boxY = 28;

    ctx.fillStyle = "rgba(10, 5, 28, 0.82)";
    ctx.fillRect(boxX, boxY, boxWidth, boxHeight);

    ctx.strokeStyle = "#D8B4FE";
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxWidth, boxHeight);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 13px 'Press Start 2P', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillText(
        zone.announcement,
        width / 2,
        boxY + boxHeight / 2,
        boxWidth - 18
    );

    ctx.restore();
}

function drawBackground(now = 0) {
    const currentZone = SPACE_ZONES[currentZoneIndex];
    const previousZone = SPACE_ZONES[previousZoneIndex];

    let transition = 1;

    if (backgroundTransitionStart > 0) {
        transition = Math.min(
            (now - backgroundTransitionStart) / ZONE_TRANSITION_DURATION,
            1
        );
    }

    const gradient = ctx.createLinearGradient(0, 0, 0, height);

    gradient.addColorStop(
        0,
        mixHexColors(previousZone.top, currentZone.top, transition)
    );
    gradient.addColorStop(
        0.5,
        mixHexColors(previousZone.middle, currentZone.middle, transition)
    );
    gradient.addColorStop(
        1,
        mixHexColors(previousZone.bottom, currentZone.bottom, transition)
    );

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
        width * 0.5, height * 0.45, 10,
        width * 0.5, height * 0.45, width * 0.7
    );

    glow.addColorStop(0, currentZone.glow);
    glow.addColorStop(1, "rgba(0,0,0,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    backgroundStars.forEach(star => {
        const twinkle = 0.65 + Math.sin(now / 500 + star.phase) * 0.25;

        ctx.globalAlpha = star.alpha * twinkle;
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(
            Math.round(star.x),
            Math.round(star.y),
            star.size,
            star.size
        );
    });

    ctx.globalAlpha = 1;
    drawZoneAnnouncement(now);
}

function createPlatform(x, y, hasStar = false, hazard = false) {
    const platform = {
        id: nextPlatformId++,
        x,
        y,
        width: PLATFORM_WIDTH,
        height: PLATFORM_HEIGHT,
        hasStar: hasStar && !hazard,
        starCollected: false,
        hazard
    };

    platforms.push(platform);
    return platform;
}

function platformPositionIsClear(x, y) {
    return !platforms.some(platform => {
        const horizontalOverlap =
            Math.abs(platform.x - x) <
            (platform.width + PLATFORM_WIDTH) / 2 + PLATFORM_CLEARANCE;

        const verticalOverlap =
            Math.abs(platform.y - y) <
            (platform.height + PLATFORM_HEIGHT) / 2 + PLATFORM_CLEARANCE;

        return horizontalOverlap && verticalOverlap;
    });
}

function isReachableFrom(basePlatform, candidateX, candidateY) {
    if (!basePlatform) return false;

    const verticalGap = basePlatform.y - candidateY;
    const horizontalGap = Math.abs(candidateX - basePlatform.x);

    return (
        verticalGap >= MIN_JUMP_HEIGHT &&
        verticalGap <= MAX_JUMP_HEIGHT &&
        horizontalGap > MIN_HORIZONTAL_GAP &&
        horizontalGap <= width * MAX_HORIZONTAL_GAP
    );
}

function getRouteStep() {
    return Math.max(22, Math.min(85, width * 0.22));
}

function generateSafeRoutePlatform(basePlatform, nextY) {
    if (!basePlatform) return null;

    const margin = PLATFORM_WIDTH / 2 + 8;
    const step = getRouteStep();
    const directions = [routeDirection, -routeDirection];

    for (const direction of directions) {
        const candidateX = Math.round(basePlatform.x + direction * step);

        if (candidateX < margin || candidateX > width - margin) continue;
        if (!isReachableFrom(basePlatform, candidateX, nextY)) continue;
        if (!platformPositionIsClear(candidateX, nextY)) continue;

        const safePlatform = createPlatform(
            candidateX,
            nextY,
            Math.random() < 0.4,
            false
        );

        routeDirection = -direction;
        return safePlatform;
    }

    const fallbackStep = Math.max(20, Math.min(35, width * 0.12));

    for (const direction of directions) {
        const candidateX = Math.round(basePlatform.x + direction * fallbackStep);

        if (candidateX < margin || candidateX > width - margin) continue;
        if (!isReachableFrom(basePlatform, candidateX, nextY)) continue;
        if (!platformPositionIsClear(candidateX, nextY)) continue;

        const safePlatform = createPlatform(
            candidateX,
            nextY,
            Math.random() < 0.4,
            false
        );

        routeDirection = -direction;
        return safePlatform;
    }

    return null;
}

function generateOptionalHazard(basePlatform, safePlatform) {
    if (!basePlatform || !safePlatform) return;
    if (Math.random() >= HAZARD_CHANCE) return;

    const margin = PLATFORM_WIDTH / 2 + 8;
    const safeDirection = Math.sign(safePlatform.x - basePlatform.x);
    const oppositeDirection = -safeDirection;

    const hazardX = Math.round(
        basePlatform.x + oppositeDirection * getRouteStep()
    );

    const hazardY = safePlatform.y;

    if (hazardX < margin || hazardX > width - margin) return;
    if (!isReachableFrom(basePlatform, hazardX, hazardY)) return;

    if (
        Math.abs(hazardX - safePlatform.x) <
        PLATFORM_WIDTH + PLATFORM_CLEARANCE
    ) return;

    if (!platformPositionIsClear(hazardX, hazardY)) return;

    createPlatform(hazardX, hazardY, false, true);
}

function generateNextRow(basePlatform = null) {
    if (!basePlatform) return null;

    const margin = PLATFORM_WIDTH / 2 + 15;
    const maxHorizontalDistance = width * MAX_HORIZONTAL_GAP;

    const MIN_VERTICAL_GAP = MIN_JUMP_HEIGHT + 5;
    const MAX_VERTICAL_GAP = MAX_JUMP_HEIGHT - 5;
    const MIN_HORIZONTAL_DISTANCE = MIN_HORIZONTAL_GAP + 8;
    const MAX_HORIZONTAL_DISTANCE = Math.min(85, maxHorizontalDistance);

    if (MAX_HORIZONTAL_DISTANCE < MIN_HORIZONTAL_DISTANCE) return null;

    function getValidCandidates() {
        const candidates = [];

        for (let i = 0; i < 100; i++) {
            const direction = Math.random() < 0.5 ? "left" : "right";

            const horizontalDistance =
                MIN_HORIZONTAL_DISTANCE +
                Math.random() * (MAX_HORIZONTAL_DISTANCE - MIN_HORIZONTAL_DISTANCE);

            const verticalGap =
                MIN_VERTICAL_GAP +
                Math.random() * (MAX_VERTICAL_GAP - MIN_VERTICAL_GAP);

            const x = basePlatform.x +
                (direction === "left" ? -horizontalDistance : horizontalDistance);

            const y = basePlatform.y - verticalGap;

            if (x < margin || x > width - margin) continue;
            if (!isReachableFrom(basePlatform, x, y)) continue;
            if (!platformPositionIsClear(x, y)) continue;

            candidates.push({ x, y, direction });
        }

        return candidates;
    }

    let candidates = getValidCandidates();
    if (candidates.length === 0) return null;

    if (
        recentRouteDirections.length >= 2 &&
        recentRouteDirections[0] === recentRouteDirections[1]
    ) {
        const preferredDirection =
            recentRouteDirections[0] === "left" ? "right" : "left";

        const preferredCandidates = candidates.filter(
            candidate => candidate.direction === preferredDirection
        );

        if (preferredCandidates.length > 0) {
            candidates = preferredCandidates;
        }
    }

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];

    recentRouteDirections.unshift(chosen.direction);
    if (recentRouteDirections.length > 2) recentRouteDirections.pop();

    const safePlatform = createPlatform(
        chosen.x,
        chosen.y,
        Math.random() < 0.4,
        false
    );

    if (Math.random() < HAZARD_CHANCE) {
        const oppositeDirection = chosen.direction === "left" ? "right" : "left";
        const hazardCandidates = [];

        for (let i = 0; i < 100; i++) {
            const horizontalDistance =
                MIN_HORIZONTAL_DISTANCE +
                Math.random() * (MAX_HORIZONTAL_DISTANCE - MIN_HORIZONTAL_DISTANCE);

            const x = basePlatform.x +
                (oppositeDirection === "left" ? -horizontalDistance : horizontalDistance);

            const y = safePlatform.y + (Math.random() * 12 - 6);

            if (x < margin || x > width - margin) continue;
            if (!isReachableFrom(basePlatform, x, y)) continue;

            if (
                Math.abs(x - safePlatform.x) <
                PLATFORM_WIDTH + PLATFORM_CLEARANCE
            ) continue;

            if (!platformPositionIsClear(x, y)) continue;

            hazardCandidates.push({ x, y });
        }

        if (hazardCandidates.length > 0) {
            const chosenHazard = hazardCandidates[
                Math.floor(Math.random() * hazardCandidates.length)
            ];

            createPlatform(chosenHazard.x, chosenHazard.y, false, true);
        }
    }

    return safePlatform;
}

function getCurrentPlatform() {
    return platforms.find(
        platform => platform.id === cosmo.currentPlatformId
    ) || null;
}

function findReachablePlatformAbove(basePlatform) {
    const candidates = platforms.filter(platform => {
        if (platform.id === basePlatform.id || platform.hazard) return false;

        return isReachableFrom(basePlatform, platform.x, platform.y);
    });

    candidates.sort((a, b) => {
        const distanceA =
            Math.abs(a.x - basePlatform.x) +
            Math.abs(a.y - basePlatform.y) * 0.5;

        const distanceB =
            Math.abs(b.x - basePlatform.x) +
            Math.abs(b.y - basePlatform.y) * 0.5;

        return distanceA - distanceB;
    });

    return candidates[0] || null;
}

function ensurePlatformsAhead(basePlatform, desiredRows = PLATFORMS_AHEAD) {
    if (!basePlatform) return;

    let anchor = basePlatform;

    for (let i = 0; i < desiredRows; i++) {
        let nextPlatform = findReachablePlatformAbove(anchor);

        if (!nextPlatform) nextPlatform = generateNextRow(anchor);
        if (!nextPlatform) break;

        anchor = nextPlatform;
    }
}

function generateInitialPlatforms(startingPlatform) {
    ensurePlatformsAhead(startingPlatform, PLATFORMS_AHEAD);
}

function initializeGame() {
    platforms = [];
    particles = [];
    recentRouteDirections = [];

    nextPlatformId = 0;
    routeDirection = 1;
    bufferedDirection = null;
    bufferedInputTime = 0;

    timeLeft = GAME_DURATION;
    scoreHeight = 0;
    nextTimeBonusHeight = 130;
    nextEventHeight = 180;
    starSurgeUntil = 0;
    collectedStars = 0;
    cameraY = 0;

    currentZoneIndex = 0;
    previousZoneIndex = 0;
    zoneAnnouncementStart = 0;
    backgroundTransitionStart = 0;

    const startX = width / 2;
    const startY = height * 0.72;

    const startingPlatform = createPlatform(startX, startY, false, false);

    cosmo.x = startX - PLAYER_WIDTH / 2;
    cosmo.y = startY - PLAYER_HEIGHT;

    cosmo.fromX = cosmo.x;
    cosmo.fromY = cosmo.y;
    cosmo.targetX = cosmo.x;
    cosmo.targetY = cosmo.y;

    cosmo.jumping = false;
    cosmo.falling = false;
    cosmo.fallVelocity = 0;
    cosmo.rotation = 0;

    cosmo.currentPlatformId = startingPlatform.id;
    cosmo.targetPlatformId = null;

    generateInitialPlatforms(startingPlatform);
    updateHUD();
}

function drawSafePlatform(platform, x, screenY) {
    ctx.shadowColor = "#A855F7";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#9333EA";
    ctx.fillRect(x, screenY, platform.width, platform.height);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#D8B4FE";
    ctx.fillRect(x + 5, screenY + 2, platform.width - 10, 3);

    ctx.fillStyle = "#6D28D9";
    ctx.fillRect(x + 5, screenY + 9, platform.width - 10, 4);
}

function drawHazardPlatform(platform, x, screenY) {
    ctx.shadowColor = "#EF4444";
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#B91C1C";
    ctx.fillRect(x, screenY + 5, platform.width, platform.height - 5);

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#F97316";
    ctx.fillRect(x + 5, screenY + 9, platform.width - 10, 3);

    const spikeCount = 6;
    const spikeWidth = 14;
    const spikeHeight = 17;

    for (let i = 0; i < spikeCount; i++) {
        const spikeX = x + 4 + i * 16;
        const spikeY = screenY + 5;

        ctx.beginPath();
        ctx.moveTo(spikeX, spikeY);
        ctx.lineTo(spikeX + spikeWidth / 2, spikeY - spikeHeight);
        ctx.lineTo(spikeX + spikeWidth, spikeY);
        ctx.closePath();

        ctx.shadowColor = "#F97316";
        ctx.shadowBlur = 9;
        ctx.fillStyle = "#FB923C";
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.beginPath();
        ctx.moveTo(spikeX + 4, spikeY - 2);
        ctx.lineTo(spikeX + spikeWidth / 2, spikeY - spikeHeight + 4);
        ctx.lineTo(spikeX + spikeWidth / 2, spikeY - 2);
        ctx.closePath();

        ctx.fillStyle = "#FDE68A";
        ctx.fill();
    }
}

function drawStar(x, y, size) {
    ctx.save();

    x = Math.round(x);
    y = Math.round(y);

    ctx.shadowColor = "#FFD447";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#FFD447";

    ctx.fillRect(x - 2, y - size, 4, size * 2);
    ctx.fillRect(x - size, y - 2, size * 2, 4);
    ctx.fillRect(x - 5, y - 5, 10, 10);

    ctx.fillStyle = "#FFF3A3";
    ctx.fillRect(x - 2, y - 6, 3, 3);

    ctx.restore();
}

function drawPlatform(platform) {
    const screenY = Math.round(platform.y - cameraY);
    const x = Math.round(platform.x - platform.width / 2);

    if (screenY < -50 || screenY > height + 50) return;

    ctx.save();

    if (platform.hazard) {
        drawHazardPlatform(platform, x, screenY);
    } else {
        drawSafePlatform(platform, x, screenY);
    }

    ctx.restore();

    if (platform.hasStar && !platform.starCollected) {
        drawStar(platform.x, screenY - 22, 9);
    }
}

function drawCosmo() {
    const drawX = Math.round(cosmo.x + cosmo.width / 2);
    const drawY = Math.round(cosmo.y + cosmo.height / 2 - cameraY);

    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.rotate(cosmo.rotation);

    ctx.fillStyle = "#6D28D9";
    ctx.fillRect(-23, -5, 7, 23);

    ctx.fillStyle = "#C084FC";
    ctx.fillRect(-23, -5, 3, 15);

    ctx.fillStyle = "#FFD447";
    ctx.fillRect(-25, 4, 3, 5);

    ctx.fillStyle = "#A855F7";
    ctx.fillRect(-15, -19, 30, 40);

    ctx.fillStyle = "#6D28D9";
    ctx.fillRect(-15, 13, 30, 8);

    ctx.fillStyle = "#C084FC";
    ctx.fillRect(-21, -8, 6, 17);
    ctx.fillRect(15, -8, 6, 17);

    ctx.fillStyle = "#F8F4FF";
    ctx.fillRect(-21, 7, 6, 6);
    ctx.fillRect(15, 7, 6, 6);

    ctx.fillStyle = "#DDD6FE";
    ctx.fillRect(-12, 20, 9, 8);
    ctx.fillRect(3, 20, 9, 8);

    ctx.fillStyle = "#7C3AED";
    ctx.fillRect(-14, 26, 12, 5);
    ctx.fillRect(2, 26, 12, 5);

    ctx.fillStyle = "#E9D5FF";
    ctx.fillRect(-18, -29, 36, 29);

    ctx.fillStyle = "#7C3AED";
    ctx.fillRect(-15, -26, 30, 23);

    ctx.fillStyle = "#21113F";
    ctx.fillRect(-12, -23, 24, 17);

    ctx.fillStyle = "#A5F3FC";
    ctx.fillRect(-9, -21, 5, 3);
    ctx.fillRect(-4, -18, 3, 3);

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(-7, -15, 4, 5);
    ctx.fillRect(4, -15, 4, 5);

    ctx.fillStyle = "#160B2B";
    ctx.fillRect(-6, -14, 2, 3);
    ctx.fillRect(5, -14, 2, 3);

    ctx.fillStyle = "#FFD447";
    ctx.fillRect(-20, -20, 3, 9);
    ctx.fillRect(17, -20, 3, 9);

    ctx.fillStyle = "#FFD447";
    ctx.fillRect(-4, 4, 8, 7);

    ctx.fillStyle = "#EC4899";
    ctx.fillRect(-2, 6, 3, 3);

    ctx.restore();
}

function createParticles(x, y, color = "#FFD447") {
    for (let i = 0; i < 10; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 90 + 30;

        particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.55,
            maxLife: 0.55,
            color
        });
    }
}

function updateParticles(delta) {
    particles.forEach(particle => {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        particle.life -= delta;
    });

    particles = particles.filter(particle => particle.life > 0);
}

function drawParticles() {
    particles.forEach(particle => {
        ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
        ctx.fillStyle = particle.color;

        ctx.fillRect(
            Math.round(particle.x),
            Math.round(particle.y - cameraY),
            4,
            4
        );
    });

    ctx.globalAlpha = 1;
}

function findNextPlatform(direction) {
    const current = getCurrentPlatform();
    if (!current) return null;

    const candidates = platforms.filter(platform => {
        if (platform.id === current.id) return false;

        const verticalGap = current.y - platform.y;
        const horizontalGap = platform.x - current.x;

        if (
            verticalGap < MIN_JUMP_HEIGHT ||
            verticalGap > MAX_JUMP_HEIGHT
        ) return false;

        if (
            Math.abs(horizontalGap) <= MIN_HORIZONTAL_GAP ||
            Math.abs(horizontalGap) > width * MAX_HORIZONTAL_GAP
        ) return false;

        if (direction === "left" && horizontalGap >= 0) return false;
        if (direction === "right" && horizontalGap <= 0) return false;

        return true;
    });

    candidates.sort((a, b) => {
        const distanceA =
            Math.abs(a.x - current.x) +
            Math.abs(a.y - current.y) * 0.5;

        const distanceB =
            Math.abs(b.x - current.x) +
            Math.abs(b.y - current.y) * 0.5;

        return distanceA - distanceB;
    });

    return candidates[0] || null;
}

function hop(direction) {
    if (!gameRunning || gameEnded || cosmo.falling) return;

    if (cosmo.jumping) {
        bufferedDirection = direction;
        bufferedInputTime = performance.now();
        return;
    }

    const currentPlatform = getCurrentPlatform();

    if (!currentPlatform) {
        beginFalling();
        return;
    }

    const target = findNextPlatform(direction);

    if (!target) {
        beginFalling();
        return;
    }

    bufferedDirection = null;
    bufferedInputTime = 0;

    cosmo.fromX = cosmo.x;
    cosmo.fromY = cosmo.y;

    cosmo.targetX = target.x - PLAYER_WIDTH / 2;
    cosmo.targetY = target.y - PLAYER_HEIGHT;
    cosmo.targetPlatformId = target.id;

    if (window.CartcadeAudio) CartcadeAudio.play("jump");
    cosmo.jumpStart = performance.now();
    cosmo.jumping = true;
    cosmo.rotation = direction === "left" ? -0.12 : 0.12;
}

function processBufferedInput(now) {
    if (!bufferedDirection) return;

    if (now - bufferedInputTime > INPUT_BUFFER_TIME) {
        bufferedDirection = null;
        bufferedInputTime = 0;
        return;
    }

    if (!cosmo.jumping && !cosmo.falling && gameRunning) {
        const direction = bufferedDirection;

        bufferedDirection = null;
        bufferedInputTime = 0;

        hop(direction);
    }
}

function updateJump(now) {
    if (!cosmo.jumping) return;

    const progress = Math.min(
        (now - cosmo.jumpStart) / JUMP_DURATION,
        1
    );

    const eased = progress * progress * (3 - 2 * progress);
    const jumpArc = Math.sin(progress * Math.PI) * 65;

    cosmo.x = cosmo.fromX + (cosmo.targetX - cosmo.fromX) * eased;
    cosmo.y = cosmo.fromY + (cosmo.targetY - cosmo.fromY) * eased - jumpArc;

    if (progress >= 1) {
        cosmo.x = cosmo.targetX;
        cosmo.y = cosmo.targetY;

        cosmo.jumping = false;
        cosmo.rotation = 0;

        landOnPlatform();
    }
}

function getRunStars() {
    return collectedStars;
}

function landOnPlatform() {
    const platform = platforms.find(p => p.id === cosmo.targetPlatformId);

    if (!platform) {
        cosmo.targetPlatformId = null;
        beginFalling();
        return;
    }

    if (platform.hazard) {
        createParticles(platform.x, platform.y, "#F97316");

        cosmo.currentPlatformId = null;
        cosmo.targetPlatformId = null;

        endGame("hazard");
        return;
    }

    cosmo.currentPlatformId = platform.id;
    cosmo.targetPlatformId = null;

    if (window.CartcadeAudio) CartcadeAudio.play("land");
    scoreHeight += 10;
    if (scoreHeight >= nextTimeBonusHeight) {
        const difficultyTier = Math.min(3, Math.floor(scoreHeight / 260));
        const extraTime = Math.max(2, 3 - difficultyTier);
        timeLeft += extraTime;
        startTime -= extraTime * 1000;
        nextTimeBonusHeight += 150 + difficultyTier * 45;
        if (window.CartcadeGameEvent) CartcadeGameEvent("HEIGHT MILESTONE! +" + extraTime + " SECONDS");
    }

    if (scoreHeight >= nextEventHeight) {
        starSurgeUntil = performance.now() + 7000;
        nextEventHeight += 220;
        if (window.CartcadeGameEvent) CartcadeGameEvent("STAR SURGE! NEXT STARS COUNT DOUBLE!");
    }

    createParticles(
        cosmo.x + PLAYER_WIDTH / 2,
        cosmo.y + PLAYER_HEIGHT,
        "#A855F7"
    );

    if (platform.hasStar && !platform.starCollected) {
        platform.starCollected = true;
        const starsGained = performance.now() < starSurgeUntil ? 2 : 1;
        collectedStars += starsGained;
        if (window.CartcadeGameEvent && starsGained === 2) CartcadeGameEvent("STAR SURGE! +2 STARS!");
        if (window.CartcadeAudio) CartcadeAudio.play("coin");

        createParticles(platform.x, platform.y - 20, "#FFD447");
    }

    ensurePlatformsAhead(platform, PLATFORMS_AHEAD);
    updateSpaceZone();
    updateHUD();
}

function beginFalling() {
    if (cosmo.falling || !gameRunning) return;

    bufferedDirection = null;
    bufferedInputTime = 0;

    cosmo.jumping = false;
    cosmo.falling = true;
    cosmo.fallVelocity = 0;
    cosmo.rotation = 0.2;

    cosmo.currentPlatformId = null;
    cosmo.targetPlatformId = null;
}

function updateFalling(delta) {
    if (!cosmo.falling) return;

    cosmo.fallVelocity += 450 * delta;
    cosmo.y += cosmo.fallVelocity * delta;
    cosmo.rotation += delta * 1.8;

    if (cosmo.y - cameraY > height + 100) {
        endGame("fall");
    }
}

function updateCamera() {
    const targetCamera = cosmo.y - height * 0.55;

    if (targetCamera < cameraY) {
        cameraY += (targetCamera - cameraY) * 0.08;
    }
}

function cleanPlatforms() {
    platforms = platforms.filter(
        platform => platform.y - cameraY < height + 250
    );
}

function updateHUD() {
    timerDisplay.textContent = Math.max(0, Math.ceil(timeLeft));
    heightDisplay.textContent = scoreHeight + " m";
    coinDisplay.textContent = Math.floor(getRunStars() / STARS_PER_COIN);
}

function updateTimer(now) {
    if (!gameRunning) return;

    const elapsed = (now - startTime) / 1000;
    timeLeft = Math.max(0, GAME_DURATION - elapsed);

    timerDisplay.textContent = Math.ceil(timeLeft);

    if (timeLeft <= 0) endGame("time");
}

function saveRewards(runStars) {
    const earnedCoins = Math.floor(runStars / STARS_PER_COIN);
    const result = CartCade.awardCoins(earnedCoins, {
        game: "COSMO'S SPACE HOPPER",
        activity: "COSMO'S SPACE HOPPER",
        score: runStars
    });

    return {
        earnedCoins: result.earnedCoins,
        totalCoins: result.balance
    };
}

function endGame(reason) {
    if (gameEnded) return;

    gameEnded = true;
    gameRunning = false;
    if (window.CartcadeAudio) CartcadeAudio.finishGame();

    bufferedDirection = null;
    bufferedInputTime = 0;

    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }

    let bestHeight = scoreHeight;

    try {
        const oldBest = Number(localStorage.getItem("skyHopperBest") || 0);
        const oldStars = Number(localStorage.getItem("skyHopperStars") || 0);

        bestHeight = Math.max(oldBest, scoreHeight);

        localStorage.setItem("skyHopperBest", String(bestHeight));
        localStorage.setItem(
            "skyHopperStars",
            String(oldStars + getRunStars())
        );
    } catch (error) {
        console.error("Unable to save best height:", error);
    }

    const runStars = getRunStars();
    const rewards = saveRewards(runStars);

    if (reason === "hazard") {
        overlayTitle.textContent = "SPACE HAZARD!";
        overlayMessage.textContent =
            "Oh no! Cosmo landed on a dangerous platform!";
    } else if (reason === "fall") {
        overlayTitle.textContent = "YOU FELL!";
        overlayMessage.textContent =
            "Cosmo lost his footing and fell into space!";
    } else {
        overlayTitle.textContent = "TIME'S UP!";
        overlayMessage.textContent =
            "Time is up! Let's see how high Cosmo reached!";
    }

    const starWord = runStars === 1 ? "star" : "stars";
    const coinWord = rewards.earnedCoins === 1 ? "Shop Coin" : "Shop Coins";

    overlayMessage.textContent +=
        " Cosmo reached " + scoreHeight +
        " meters and collected " + runStars + " " + starWord +
        "! You earned " + rewards.earnedCoins + " " + coinWord + ".";

    gameInstructions.innerHTML = `
        <strong>YOUR RESULTS</strong>
        <span>HEIGHT: ${scoreHeight} m</span>
        <span>STARS COLLECTED: ${runStars}</span>
        <span>BEST HEIGHT: ${bestHeight} m</span>
        <span>SHOP COINS EARNED: ${rewards.earnedCoins}</span>
        <span>TOTAL BALANCE: ${rewards.totalCoins}</span>
    `;

    startButton.textContent = "↻ PLAY AGAIN";
    gameOverlay.classList.remove("hidden");

    updateHUD();
}

function drawGame(now = 0) {
    drawBackground(now);

    platforms
        .slice()
        .sort((a, b) => b.y - a.y)
        .forEach(drawPlatform);

    drawParticles();

    if (!cosmo.falling || cosmo.y - cameraY < height + 100) {
        drawCosmo();
    }
}

function gameLoop(now) {
    if (!gameRunning) return;

    const delta = Math.min((now - lastFrameTime) / 1000, 0.04);
    lastFrameTime = now;

    updateTimer(now);

    if (gameRunning) {
        updateJump(now);
        processBufferedInput(now);

        updateFalling(delta);
        updateCamera();
        updateParticles(delta);
        cleanPlatforms();

        const currentPlatform = getCurrentPlatform();

        if (currentPlatform) {
            ensurePlatformsAhead(currentPlatform, PLATFORMS_AHEAD);
        }
    }

    drawGame(now);

    if (gameRunning) {
        animationFrame = requestAnimationFrame(gameLoop);
    }
}

function startGame() {
    if (window.CartcadeAudio) { CartcadeAudio.startMusic(); CartcadeAudio.play("start"); }
    if (animationFrame !== null) {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
    }

    initializeGame();

    gameEnded = false;
    gameRunning = true;

    startTime = performance.now();
    lastFrameTime = startTime;

    gameOverlay.classList.add("hidden");
    startButton.textContent = "▶ START GAME";

    animationFrame = requestAnimationFrame(gameLoop);
}

document.addEventListener("keydown", event => {
    if (!gameRunning) return;

    const key = event.key.toLowerCase();

    if (key === "arrowleft" || key === "a") {
        event.preventDefault();
        hop("left");
    }

    if (key === "arrowright" || key === "d") {
        event.preventDefault();
        hop("right");
    }
});

if (moveLeftButton) {
    moveLeftButton.addEventListener("pointerdown", event => {
        event.preventDefault();
        hop("left");
    });
}

if (moveRightButton) {
    moveRightButton.addEventListener("pointerdown", event => {
        event.preventDefault();
        hop("right");
    });
}

canvas.addEventListener("pointerdown", event => {
    if (!gameRunning) return;

    const direction = event.clientX < width / 2 ? "left" : "right";
    hop(direction);
});

startButton.addEventListener("click", startGame);

window.CartcadePause && window.CartcadePause.register({
    isActive: function () { return gameRunning && !gameEnded; },
    pause: function () {
        gameRunning = false;
        pausedAt = performance.now();
        if (animationFrame !== null) cancelAnimationFrame(animationFrame);
        animationFrame = null;
    },
    resume: function () {
        const now = performance.now();
        if (pausedAt) {
            const pausedDuration = now - pausedAt;
            startTime += pausedDuration;
            if (starSurgeUntil > 0) starSurgeUntil += pausedDuration;
        }
        pausedAt = 0;
        gameRunning = true;
        lastFrameTime = now;
        animationFrame = requestAnimationFrame(gameLoop);
    },
    restart: startGame,
    mainMenu: function () { window.location.href = "games.html"; }
});

initializeGame();
drawGame();