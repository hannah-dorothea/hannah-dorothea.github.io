// Busy Bee: a little game for Hannah's website.
// Part 1 (top): the levels and the rules.
// Part 2 (bottom): drawing, controls and the high score board.

// ---------- Part 1: levels and rules ----------

const W = 800, H = 450, GROUND = 400;          // the game's own size; it's scaled to fit the screen
const GRAVITY = 1300, FLAP = -400, MAX_FALL = 600;
const BEE_X = 170, BEE_R = 12;                 // where the bee sits on screen, and how big it is for bumps
const LIVES = 3;

// The five levels. Change these numbers to make the game easier or harder.
const LEVELS = [
  { name: "Sunny meadow", note: "Just sunflowers. Collect all the pollen you can!",
    flowers: 10, speed: 140, walls: 0, topWalls: false, gap: 0, traps: 0, wasps: 0 },
  { name: "Garden walls", note: "Fly over the garden walls.",
    flowers: 12, speed: 150, walls: 5, topWalls: false, gap: 0, traps: 0, wasps: 0 },
  { name: "Snappy patch", note: "Spiky vines hang down, and the flytraps snap!",
    flowers: 14, speed: 160, walls: 5, topWalls: true, gap: 185, traps: 4, wasps: 0 },
  { name: "Wasp valley", note: "Wasps are about. Keep your distance!",
    flowers: 15, speed: 170, walls: 6, topWalls: true, gap: 175, traps: 4, wasps: 6 },
  { name: "Home to the hive", note: "Everything at once. Bring the pollen home!",
    flowers: 18, speed: 185, walls: 8, topWalls: true, gap: 165, traps: 6, wasps: 10 },
];

// A "random" number maker that gives the same numbers every time,
// so each level is always laid out the same way.
function seededRandom(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Builds one level: where the sunflowers, walls, flytraps, wasps and hive go.
function makeLevel(n) {
  const cfg = LEVELS[n];
  const rnd = seededRandom(1234 + n * 977);
  const between = (a, b) => a + (b - a) * rnd();

  const flowers = [];
  let x = 520;
  for (let i = 0; i < cfg.flowers; i++) {
    const big = rnd() < 0.4;                     // 4 in 10 flowers are big
    const pollen = big ? 2 : 1;
    flowers.push({ x, y: between(150, 320), r: big ? 30 : 21, pollen, total: pollen, sway: rnd() * 6.28 });
    x += between(300, 360);
  }
  const hive = { x: x + 60, y: 190 };

  // The spaces halfway between two flowers can hold a wall or a flytrap.
  // The first space stays empty, for a gentle start.
  const slots = [];
  for (let i = 1; i < flowers.length - 1; i++) slots.push((flowers[i].x + flowers[i + 1].x) / 2);
  for (let i = slots.length - 1; i > 0; i--) {   // shuffle
    const j = Math.floor(rnd() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  const walls = [];
  for (let i = 0; i < cfg.walls && slots.length; i++) {
    const sx = slots.pop();
    if (cfg.topWalls) {
      const middle = between(150, 250);
      walls.push({ x: sx, w: 54, gapTop: middle - cfg.gap / 2, gapBottom: middle + cfg.gap / 2 });
    } else {
      walls.push({ x: sx, w: 54, gapTop: 0, gapBottom: between(250, 320) });   // ground wall only
    }
  }

  const traps = [];
  for (let i = 0; i < cfg.traps && slots.length; i++) {
    traps.push({ x: slots.pop(), h: between(70, 120), period: between(1.6, 2.4), phase: rnd() * 6.28 });
  }

  const wasps = [];
  for (let i = 0; i < cfg.wasps; i++) {
    wasps.push({ trigger: between(900, hive.x - 500), baseY: between(90, 330), speed: between(70, 120),
                 amp: between(20, 50), phase: rnd() * 6.28, x: 0, y: 0, active: false, gone: false });
  }

  const totalPollen = flowers.reduce((n, f) => n + f.total, 0);
  return { cfg, flowers, walls, traps, wasps, hive, totalPollen };
}

// Where a flytrap's head is right now: it snaps up and down.
function trapHead(t, time) {
  const lift = Math.max(0, Math.sin(time * 2 * Math.PI / t.period + t.phase));
  return { y: GROUND - t.h - 80 * lift, open: 0.15 + 0.45 * (0.5 + 0.5 * Math.sin(time * 7 + t.phase)) };
}

function circleHitsRect(cx, cy, r, x, y, w, h) {
  const nx = Math.max(x, Math.min(cx, x + w)), ny = Math.max(y, Math.min(cy, y + h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}

// High scores, kept in this browser's local storage (they stay on this computer only).
const SCORE_KEY = "busyBee.highScores";
function loadScores() {
  try { const v = JSON.parse(localStorage.getItem(SCORE_KEY)); return Array.isArray(v) ? v : []; }
  catch (e) { return []; }
}
function saveScores(list) { try { localStorage.setItem(SCORE_KEY, JSON.stringify(list)); } catch (e) {} }
// The last name typed in, so it can be filled in for next time.
const NAME_KEY = "busyBee.lastName";
function loadName() { try { return localStorage.getItem(NAME_KEY) || ""; } catch (e) { return ""; } }
function saveName(name) { try { localStorage.setItem(NAME_KEY, name); } catch (e) {} }
function makesTheBoard(score, list) { return score > 0 && (list.length < 10 || score > list[list.length - 1].score); }
function addScore(list, entry) {
  return [...list, entry].sort((a, b) => b.score - a.score || a.date.localeCompare(b.date)).slice(0, 10);
}

// ---------- Part 2: the page ----------
if (typeof document !== "undefined") {
  const canvas = document.getElementById("game");
  const overlay = document.getElementById("overlay");
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let state = "title";        // title, ready, playing, paused, levelDone, over
  let levelNo = 0, level = makeLevel(0);
  let camX = 0, time = 0, score = 0, levelPollen = 0, lives = LIVES, hurt = 0;
  const bee = { y: 220, vy: 0 };
  let sparkles = [], hudPulse = 0;

  // Clouds: a fixed set that repeats as the garden scrolls past.
  const clouds = [[60, 70, 1], [300, 50, 0.8], [520, 95, 1.2], [760, 60, 0.9], [980, 85, 1.1]];

  function startLevel(n) {
    levelNo = n; level = makeLevel(n);
    camX = 0; levelPollen = 0; hurt = 0;
    bee.y = 220; bee.vy = 0; sparkles = [];
    state = "ready";
    hideOverlay();
  }
  function newGame() { score = 0; lives = LIVES; startLevel(0); }

  function flap() {
    if (state === "ready" || state === "paused") state = "playing";
    if (state === "playing") bee.vy = FLAP;
  }

  function loseLife() {
    lives--;
    if (lives <= 0) { endRun(false); return; }
    hurt = 2;                                   // 2 seconds of safety after a bump
    if (bee.y + BEE_R > GROUND - 20) bee.y = GROUND - 90;
    bee.vy = FLAP;
  }

  function update(dt) {
    time += dt;
    hudPulse = Math.max(0, hudPulse - dt);
    sparkles = sparkles.filter(s => (s.t += dt) < 0.6);
    if (state === "ready") { bee.y = 220 + Math.sin(time * 3) * 8; return; }
    if (state !== "playing") return;

    camX += level.cfg.speed * dt;
    bee.vy = Math.min(bee.vy + GRAVITY * dt, MAX_FALL);
    bee.y += bee.vy * dt;
    if (bee.y < BEE_R + 4) { bee.y = BEE_R + 4; bee.vy = 0; }
    hurt = Math.max(0, hurt - dt);
    const bx = camX + BEE_X;

    // Collect pollen by flying through a sunflower.
    for (const f of level.flowers) {
      if (f.pollen > 0 && Math.hypot(bx - f.x, bee.y - f.y) < f.r + 16) {
        for (let k = 0; k < f.pollen; k++) sparkles.push({ x: f.x - camX + k * 12, y: f.y, t: -k * 0.08 });
        score += f.pollen; levelPollen += f.pollen; f.pollen = 0; hudPulse = 0.3;
      }
    }

    // Wasps fly in from the right when the bee gets near.
    for (const w of level.wasps) {
      if (!w.active && !w.gone && camX + W > w.trigger) { w.active = true; w.x = camX + W + 40; }
      if (w.active) {
        w.x -= w.speed * dt;
        w.y = w.baseY + Math.sin(time * 3 + w.phase) * w.amp;
        if (w.x < camX - 60) { w.active = false; w.gone = true; }
      }
    }

    if (hurt === 0) {
      let hit = bee.y + BEE_R > GROUND;
      for (const w of level.walls) {
        const left = w.x - w.w / 2;
        if (circleHitsRect(bx, bee.y, BEE_R, left, w.gapBottom, w.w, GROUND - w.gapBottom)) hit = true;
        if (w.gapTop > 0 && circleHitsRect(bx, bee.y, BEE_R, left, 0, w.w, w.gapTop)) hit = true;
      }
      for (const t of level.traps) if (Math.hypot(bx - t.x, bee.y - trapHead(t, time).y) < 20 + BEE_R) hit = true;
      for (const w of level.wasps) if (w.active && Math.hypot(bx - w.x, bee.y - w.y) < 16 + BEE_R) hit = true;
      if (hit) loseLife();
    } else if (bee.y + BEE_R > GROUND) {
      bee.y = GROUND - BEE_R; bee.vy = FLAP * 0.9;  // bounce while safe
    }

    if (state === "playing" && bx >= level.hive.x - 10) levelDone();
  }

  // ----- Drawing -----
  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, "#7cc8ff"); g.addColorStop(0.7, "#bfe6ff"); g.addColorStop(1, "#fff2c2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND);
    // the sun
    const sun = ctx.createRadialGradient(690, 70, 10, 690, 70, 90);
    sun.addColorStop(0, "rgba(255,236,120,1)"); sun.addColorStop(0.35, "rgba(255,214,80,0.9)"); sun.addColorStop(1, "rgba(255,214,80,0)");
    ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(690, 70, 90, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffe15a"; ctx.beginPath(); ctx.arc(690, 70, 30, 0, 7); ctx.fill();
    // clouds drift slowly
    const span = 1100;
    for (const [cx, cy, s] of clouds) {
      const x = ((cx - camX * 0.15) % span + span) % span - 120;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      for (const [dx, dy, r] of [[0, 0, 22], [24, -10, 26], [50, 0, 20], [24, 8, 22]]) {
        ctx.beginPath(); ctx.arc(x + dx * s, cy + dy * s, r * s, 0, 7); ctx.fill();
      }
    }
    // rolling hills, far and near
    for (const [base, amp, freq, speed, colour] of [[330, 22, 0.008, 0.3, "#a6dc72"], [365, 16, 0.013, 0.55, "#7fca55"]]) {
      ctx.fillStyle = colour; ctx.beginPath(); ctx.moveTo(0, GROUND);
      for (let x = 0; x <= W; x += 10) ctx.lineTo(x, base + Math.sin((x + camX * speed) * freq) * amp);
      ctx.lineTo(W, GROUND); ctx.fill();
    }
  }

  function drawGround() {
    ctx.fillStyle = "#62b83f"; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#4e9c33";
    const off = camX % 14;
    for (let x = -off; x < W; x += 14) {
      ctx.beginPath(); ctx.moveTo(x, GROUND + 6); ctx.lineTo(x + 5, GROUND - 6); ctx.lineTo(x + 10, GROUND + 6); ctx.fill();
    }
    ctx.fillStyle = "#57a838"; ctx.fillRect(0, GROUND + 14, W, H - GROUND - 14);
  }

  function drawSunflower(f) {
    const sx = f.x - camX;
    if (sx < -80 || sx > W + 80) return;
    const sway = Math.sin(time * 1.5 + f.sway) * 3;
    // stem and leaves
    ctx.strokeStyle = "#4b9a35"; ctx.lineWidth = f.r > 25 ? 7 : 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(sx, GROUND + 4); ctx.quadraticCurveTo(sx - 8, (GROUND + f.y) / 2, sx + sway, f.y); ctx.stroke();
    ctx.fillStyle = "#5cab43";
    const ly = (GROUND + f.y) / 2 + 20;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(sx - 4, ly + side * 14); ctx.rotate(side * 0.5 - (side < 0 ? Math.PI : 0) + 0.2);
      ctx.beginPath(); ctx.ellipse(16, 0, 18, 7, 0, 0, 7); ctx.fill(); ctx.restore();
    }
    // the flower head: two layers of long pointed petals, like Hannah's garden sunflower
    ctx.save(); ctx.translate(sx + sway, f.y);
    const n = 16, len = f.r, wid = f.r * 0.22;
    for (const [layer, colour] of [[0.5, "#eba90e"], [0, "#fbc824"]]) {
      ctx.fillStyle = colour;
      for (let i = 0; i < n; i++) {
        ctx.save(); ctx.rotate((i + layer) * 2 * Math.PI / n);
        ctx.beginPath(); ctx.moveTo(0, -f.r * 0.35);
        ctx.quadraticCurveTo(wid, -f.r * 0.35 - len * 0.5, 0, -f.r * 0.35 - len);
        ctx.quadraticCurveTo(-wid, -f.r * 0.35 - len * 0.5, 0, -f.r * 0.35);
        ctx.fill(); ctx.restore();
      }
    }
    ctx.fillStyle = "#5b2410"; ctx.beginPath(); ctx.arc(0, 0, f.r * 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = "#3b2412"; ctx.beginPath(); ctx.arc(0, 0, f.r * 0.33, 0, 7); ctx.fill();
    // pollen drops waiting to be collected
    for (let k = 0; k < f.pollen; k++) {
      const px = (k - (f.pollen - 1) / 2) * 14, py = -4 + Math.sin(time * 4 + k) * 2;
      ctx.fillStyle = "rgba(255,240,120,0.5)"; ctx.beginPath(); ctx.arc(px, py, 10, 0, 7); ctx.fill();
      ctx.fillStyle = "#ffd21f"; ctx.strokeStyle = "#e89a00"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px, py - 9); ctx.quadraticCurveTo(px + 7, py, px, py + 6); ctx.quadraticCurveTo(px - 7, py, px, py - 9);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px - 2, py - 1, 1.8, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawWall(w) {
    const left = w.x - w.w / 2 - camX;
    if (left < -80 || left > W + 20) return;
    const brick = (x, y, wd, ht) => {
      ctx.fillStyle = "#e0794c"; ctx.fillRect(x, y, wd, ht);
      ctx.strokeStyle = "#f6cfae"; ctx.lineWidth = 2;
      for (let row = 0, yy = y; yy < y + ht; row++, yy += 16) {
        ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + wd, yy); ctx.stroke();
        for (let xx = x + (row % 2 ? 13 : 0); xx < x + wd; xx += 27) {
          ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, Math.min(yy + 16, y + ht)); ctx.stroke();
        }
      }
    };
    brick(left, w.gapBottom, w.w, GROUND - w.gapBottom);
    ctx.fillStyle = "#b9572f"; ctx.fillRect(left - 5, w.gapBottom - 4, w.w + 10, 10);          // top cap
    if (w.gapTop > 0) drawVines(left, w.gapTop, w.w);
  }

  // Spiky vines hanging down from a branch, from the top of the screen to "bottom".
  function drawVines(left, bottom, w) {
    const strands = [[left + 10, bottom - 14, 0], [left + w / 2, bottom, 2], [left + w - 10, bottom - 8, 4]];
    for (const [x0, end, seed] of strands) {
      const wob = y => x0 + Math.sin(y * 0.05 + seed) * 4;
      ctx.strokeStyle = "#3f7d2e"; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x0, 0);
      for (let y = 0; y <= end; y += 8) ctx.lineTo(wob(y), y);
      ctx.stroke();
      ctx.fillStyle = "#2c5a20";                                      // thorns, alternating sides
      for (let y = 12 + seed * 3, k = 0; y < end - 6; y += 16, k++) {
        const x = wob(y), s = k % 2 ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + s * 11, y + 3); ctx.lineTo(x, y + 4); ctx.fill();
      }
      ctx.fillStyle = "#5cab43";                                      // a few leaves
      for (let y = 30 + seed * 5; y < end - 20; y += 55) {
        ctx.beginPath(); ctx.ellipse(wob(y) + 7, y, 9, 4, 0.6, 0, 7); ctx.fill();
      }
      ctx.fillStyle = "#2c5a20";                                      // a spiky tip
      ctx.beginPath(); ctx.moveTo(wob(end) - 5, end - 2); ctx.lineTo(wob(end), end + 8); ctx.lineTo(wob(end) + 5, end - 2); ctx.fill();
    }
    ctx.fillStyle = "#8a5a2b"; ctx.fillRect(left - 12, 0, w + 24, 9);   // the branch they hang from
  }

  function drawTrap(t) {
    const sx = t.x - camX;
    if (sx < -60 || sx > W + 60) return;
    const head = trapHead(t, time);
    ctx.strokeStyle = "#3f8f3a"; ctx.lineWidth = 6; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(sx, GROUND + 4); ctx.quadraticCurveTo(sx + 10, (GROUND + head.y) / 2, sx + 4, head.y + 10); ctx.stroke();
    ctx.fillStyle = "#4fa83f";
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx + side * 14, GROUND - 6, 16, 6, side * -0.4, 0, 7); ctx.fill(); }
    // the snapping jaws, facing the bee
    ctx.save(); ctx.translate(sx + 8, head.y);
    for (const dir of [-1, 1]) {
      ctx.save(); ctx.rotate(-dir * head.open);
      ctx.fillStyle = "#62b84a"; ctx.beginPath(); ctx.ellipse(-14, 0, 22, 12, 0, dir < 0 ? Math.PI : 0, dir < 0 ? 2 * Math.PI : Math.PI); ctx.fill();
      ctx.fillStyle = "#e8475f"; ctx.beginPath(); ctx.ellipse(-14, 0, 18, 8, 0, dir < 0 ? Math.PI : 0, dir < 0 ? 2 * Math.PI : Math.PI); ctx.fill();
      ctx.fillStyle = "#fff";
      for (let k = 0; k < 5; k++) {
        const tx = -32 + k * 8;
        ctx.beginPath(); ctx.moveTo(tx, 0); ctx.lineTo(tx + 3, dir * -7); ctx.lineTo(tx + 6, 0); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWasp(w) {
    const sx = w.x - camX;
    ctx.save(); ctx.translate(sx, w.y);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    const flapA = Math.sin(time * 50) * 0.5;
    ctx.beginPath(); ctx.ellipse(2, -10, 10, 5, -0.6 + flapA, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffb000"; ctx.beginPath(); ctx.ellipse(0, 0, 20, 9, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = "#1d1d1d"; for (const x of [-2, 6, 14]) ctx.fillRect(x, -10, 4, 20);
    ctx.restore();
    ctx.fillStyle = "#1d1d1d";
    ctx.beginPath(); ctx.moveTo(19, -2); ctx.lineTo(29, 0); ctx.lineTo(19, 3); ctx.fill();              // stinger
    ctx.beginPath(); ctx.arc(-15, -2, 3, 0, 7); ctx.fill();                                             // eye
    ctx.strokeStyle = "#1d1d1d"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-20, -8); ctx.lineTo(-11, -5); ctx.stroke();                            // cross eyebrow
    ctx.restore();
  }

  function drawHive() {
    const sx = level.hive.x - camX;
    if (sx > W + 120) return;
    ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 12; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(sx + 160, -10); ctx.quadraticCurveTo(sx + 60, 90, sx - 40, 110); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx, 105); ctx.lineTo(sx, 130); ctx.stroke();
    ctx.fillStyle = "#6fbf4a";
    for (const [lx, ly] of [[sx + 100, 40], [sx + 40, 85], [sx - 20, 100]]) { ctx.beginPath(); ctx.ellipse(lx, ly, 18, 8, 0.4, 0, 7); ctx.fill(); }
    const bands = [[0, 28], [22, 40], [46, 50], [72, 54], [98, 50], [122, 40]];
    for (const [dy, rx] of bands) {
      ctx.fillStyle = "#f2b544"; ctx.strokeStyle = "#cf8d1f"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx, 140 + dy, rx, 14, 0, 0, 7); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = "#5a3412"; ctx.beginPath(); ctx.ellipse(sx - 6, 236, 14, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "bold 15px system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("Home", sx, 196);
  }

  function drawBee() {
    if (hurt > 0 && Math.floor(time * 10) % 2 === 0) return;     // blink while safe after a bump
    ctx.save(); ctx.translate(BEE_X, bee.y);
    ctx.rotate(state === "playing" ? Math.max(-0.5, Math.min(0.7, bee.vy / 650)) : 0);
    // wings
    const flapA = Math.sin(time * 40) * 0.6;
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.strokeStyle = "rgba(120,170,220,0.8)"; ctx.lineWidth = 1;
    for (const [dx, a] of [[-4, -0.4], [4, 0.1]]) {
      ctx.beginPath(); ctx.ellipse(dx, -14, 10, 6, a + flapA, 0, 7); ctx.fill(); ctx.stroke();
    }
    // body with stripes
    ctx.fillStyle = "#ffcf33"; ctx.beginPath(); ctx.ellipse(0, 0, 17, 13, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = "#2a2116"; for (const x of [-9, 1]) ctx.fillRect(x, -14, 5, 28);
    ctx.restore();
    ctx.strokeStyle = "#e0a400"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, 17, 13, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = "#2a2116"; ctx.beginPath(); ctx.moveTo(-16, -3); ctx.lineTo(-24, 0); ctx.lineTo(-16, 3); ctx.fill();   // stinger
    // face
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(9, -3, 4.5, 0, 7); ctx.fill();
    ctx.fillStyle = "#2a2116"; ctx.beginPath(); ctx.arc(10.5, -3, 2.3, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2a2116"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(10, 3, 3.5, 0.2, 2.2); ctx.stroke();                                    // smile
    ctx.beginPath(); ctx.moveTo(10, -10); ctx.quadraticCurveTo(14, -20, 19, -19); ctx.stroke();       // antenna
    ctx.fillStyle = "#ff9fb0"; ctx.beginPath(); ctx.arc(14, 3, 2.5, 0, 7); ctx.fill();               // rosy cheek
    ctx.restore();
  }

  function drawSparkles() {
    for (const s of sparkles) {
      if (s.t < 0) continue;
      const p = s.t / 0.6, x = s.x + (40 - s.x) * p, y = s.y + (30 - s.y) * p - Math.sin(p * Math.PI) * 60;
      ctx.fillStyle = `rgba(255,205,30,${1 - p * 0.5})`;
      ctx.beginPath(); ctx.arc(x, y, 6 - p * 3, 0, 7); ctx.fill();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function drawHud() {
    ctx.fillStyle = "rgba(255,255,255,0.85)"; roundRect(14, 12, 128, 36, 18); ctx.fill();
    const s = 1 + hudPulse;
    ctx.save(); ctx.translate(36, 30); ctx.scale(s, s);
    ctx.fillStyle = "#ffd21f"; ctx.strokeStyle = "#e89a00"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(8, 0, 0, 7); ctx.quadraticCurveTo(-8, 0, 0, -10); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "#3b2a10"; ctx.font = "bold 18px system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText(score, 54, 37);
    ctx.textAlign = "center"; ctx.fillStyle = "rgba(255,255,255,0.85)"; roundRect(W / 2 - 60, 12, 120, 36, 18); ctx.fill();
    ctx.fillStyle = "#2f6b3a"; ctx.fillText(`Level ${levelNo + 1}`, W / 2, 37);
    ctx.fillStyle = "rgba(255,255,255,0.85)"; roundRect(W - 122, 12, 108, 36, 18); ctx.fill();
    for (let i = 0; i < LIVES; i++) {
      const x = W - 100 + i * 30, y = 30;
      ctx.fillStyle = i < lives ? "#ff5a6e" : "#e3d6c4";
      ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.bezierCurveTo(x - 14, y - 2, x - 6, y - 12, x, y - 4);
      ctx.bezierCurveTo(x + 6, y - 12, x + 14, y - 2, x, y + 8); ctx.fill();
    }
  }

  function drawMessage(title, line1, line2) {
    ctx.fillStyle = "rgba(255,253,246,0.92)"; roundRect(W / 2 - 230, 120, 460, 140, 18); ctx.fill();
    ctx.textAlign = "center"; ctx.fillStyle = "#2f6b3a"; ctx.font = "bold 26px Georgia, serif";
    ctx.fillText(title, W / 2, 162);
    ctx.fillStyle = "#3b3a30"; ctx.font = "17px system-ui, sans-serif"; ctx.fillText(line1, W / 2, 196);
    ctx.fillStyle = "#8a6a10"; ctx.font = "bold 16px system-ui, sans-serif"; ctx.fillText(line2, W / 2, 232);
  }

  function draw() {
    drawSky();
    level.walls.forEach(drawWall);
    level.traps.forEach(drawTrap);
    drawHive();
    drawGround();
    level.flowers.forEach(drawSunflower);
    level.wasps.forEach(w => w.active && drawWasp(w));
    drawBee();
    drawSparkles();
    if (state !== "title") drawHud();
    if (state === "ready") drawMessage(`Level ${levelNo + 1}: ${level.cfg.name}`, level.cfg.note, "Tap, click or press Space to fly");
    if (state === "paused") drawMessage("Paused", "Have a rest!", "Tap, click or press Space to carry on");
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    update(dt); draw();
    requestAnimationFrame(frame);
  }

  // ----- Screens on top of the game: title, level complete, game over, high scores -----
  function showOverlay(html) { overlay.innerHTML = html; overlay.hidden = false; const b = overlay.querySelector("button, input"); if (b) b.focus(); }
  function hideOverlay() { overlay.hidden = true; overlay.innerHTML = ""; }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function scoreTable(list, highlight) {
    if (!list.length) return '<p class="small">No scores on this device yet. Be the first!</p>';
    return '<table class="scores"><thead><tr><th>#</th><th>Name</th><th>Pollen</th><th>Level</th><th>Date</th></tr></thead><tbody>' +
      list.map((s, i) => `<tr${s === highlight ? ' class="mine"' : ""}><td>${i + 1}</td><td>${esc(s.name)}</td><td>${s.score}</td><td>${s.level}</td><td>${esc(s.date)}</td></tr>`).join("") +
      "</tbody></table>";
  }

  function showTitle() {
    state = "title";
    showOverlay(`<h2>Busy Bee</h2>
      <p>Help the little bee collect pollen from the sunflowers and fly it home to the hive.</p>
      <p class="small">Small sunflowers have 1 drop of pollen, big ones have 2. You have 3 lives.</p>
      <button id="play" type="button">Play</button> <button id="board" type="button" class="quiet">Best scores</button>`);
    overlay.querySelector("#play").onclick = newGame;
    overlay.querySelector("#board").onclick = () => showBoard(null);
  }

  function levelDone() {
    state = "levelDone";
    if (levelNo === LEVELS.length - 1) { endRun(true); return; }
    showOverlay(`<h2>Level ${levelNo + 1} complete!</h2>
      <p>You brought home <b>${levelPollen}</b> of ${level.totalPollen} pollen drops on this level.</p>
      <p>Total pollen so far: <b>${score}</b></p>
      <p class="small">Next: ${esc(LEVELS[levelNo + 1].name)}</p>
      <button id="next" type="button">Next level</button>`);
    overlay.querySelector("#next").onclick = () => startLevel(levelNo + 1);
  }

  function endRun(won) {
    state = "over";
    const list = loadScores();
    const heading = won ? "You made it home to the hive!" : "Oh no, out of lives!";
    const reached = levelNo + 1;
    if (makesTheBoard(score, list)) {
      showOverlay(`<h2>${heading}</h2>
        <p>You collected <b>${score}</b> pollen. That's one of the best scores on this device!</p>
        <form id="nameForm"><label for="name">Your name</label>
        <input id="name" maxlength="12" autocomplete="off" required>
        <button type="submit">Save</button></form>`);
      const nameBox = overlay.querySelector("#name");
      nameBox.value = loadName();                          // last time's name, ready to keep or type over
      nameBox.focus(); nameBox.select();
      overlay.querySelector("#nameForm").onsubmit = e => {
        e.preventDefault();
        const name = nameBox.value.trim() || "Bee";
        saveName(name);
        const entry = { name, score, level: reached,
                        date: new Date().toISOString().slice(0, 10) };
        const updated = addScore(list, entry);
        saveScores(updated);
        showBoard(updated.find(s => s === entry));
      };
    } else {
      showOverlay(`<h2>${heading}</h2>
        <p>You collected <b>${score}</b> pollen.</p>
        ${scoreTable(list)}
        <button id="again" type="button">Play again</button>`);
      overlay.querySelector("#again").onclick = newGame;
    }
  }

  function showBoard(highlight) {
    showOverlay(`<h2>Best scores on this device</h2>${scoreTable(loadScores(), highlight)}
      <p class="small">Only games played on this device are shown here. Scores aren't shared online.</p>
      <button id="again" type="button">Play</button>`);
    // the highlighted entry is a copy after loading, so match it by its details
    if (highlight) {
      overlay.querySelectorAll("tbody tr").forEach((tr, i) => {
        const s = loadScores()[i];
        if (s && s.name === highlight.name && s.score === highlight.score && s.date === highlight.date) tr.classList.add("mine");
      });
    }
    overlay.querySelector("#again").onclick = newGame;
  }

  // ----- Controls -----
  window.addEventListener("keydown", e => {
    if (e.target.closest && e.target.closest("input, button, textarea")) return;
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW") {
      if (state === "ready" || state === "playing" || state === "paused") { e.preventDefault(); flap(); }
    }
  });
  canvas.addEventListener("pointerdown", e => { e.preventDefault(); flap(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "playing") state = "paused"; });

  // Shortcuts for testing, e.g. busyBeeTest.startLevel(2) jumps to level 3; skipTo(x) jumps along the level;
  // end(points) ends a game with that many pollen, to check the score screens.
  window.busyBeeTest = { startLevel, skipTo: x => { camX = x; }, end: points => { score = points; endRun(false); } };
  showTitle();
  requestAnimationFrame(frame);
}
