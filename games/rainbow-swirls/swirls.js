// Rainbow swirls: a small water simulation ("stable fluids").
// The water is a grid of cells. Each cell knows how fast the water moves there
// (u = sideways, v = up/down). The colour lives on a second, finer grid, so it looks
// crisp while the slow part (working out the water's movement) stays quick.
// Every frame: fingers push the water and add colour, the water carries itself
// and the colour along, and the colour slowly fades.
(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const box = document.getElementById("box");
  const hint = document.getElementById("hint");

  // ---- Settings you can play with ----
  const CELLS_ACROSS = 130;   // water grid along the longer side (more = finer swirls, but slower)
  const MAX_DETAIL = 6;       // the colour grid has up to this many times more squares across (sharper picture)
  const PIXELS_PER_SQUARE = 1.5; // aim for one colour square per this many screen pixels
  const MAX_COLOUR_SQUARES = 320000; // never more colour squares than this in total (keeps phones smooth)
  const FADE_SECONDS = 20;    // colour drops to about a third in this time
  const SWIRL = 3;            // extra spin for small swirls (the "turbulence")
  const GLOW = 3;             // how bright the colours shine
  const PUSH = 0.3;           // how hard taps and strokes push the water (lower = slower)
  const SETTLE = 0.08;        // how quickly the water calms down (higher = calmer; low = keeps flowing)
  const WHIRL_SPEED = 14;     // how fast a tap's whirlpool spins (water cells per second)
  const WOBBLE = 1.5;         // how much the edges of a stroke wobble (0 = smooth)
  const TOP_SPEED = 20;      // the water never flows faster than this (water cells per second)
  const HUE_STEP = 30;        // how far round the rainbow each new touch moves
  const PRESSURE_ROUNDS = 20; // how carefully the water is kept from squashing

  let width = 0, height = 0, ratio = 1;
  let W = 0, H = 0;           // water grid size in cells
  let DW = 0, DH = 0;         // colour grid size in cells
  let DETAIL = 3;             // colour squares per water square, chosen to suit the screen
  let detailLimit = MAX_DETAIL;  // lowered automatically if the device can't keep up
  let u, v, u0, v0, p, div, curl;  // water grid
  let r, g, b, r0, g0, b0;         // colour grid
  let picture, pictureCtx, img;    // one pixel per colour cell, stretched to fill the screen
  let hue = -HUE_STEP;

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth; height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    const scale = CELLS_ACROSS / Math.max(width, height);
    W = Math.max(20, Math.round(width * scale)); H = Math.max(20, Math.round(height * scale));
    // bigger screens get a finer colour grid, so the colour stays sharp when stretched
    DETAIL = Math.max(3, Math.min(detailLimit, Math.round(canvas.width / PIXELS_PER_SQUARE / (W - 2))));
    while (DETAIL > 3 && (W - 2) * (H - 2) * DETAIL * DETAIL > MAX_COLOUR_SQUARES) DETAIL--;
    DW = (W - 2) * DETAIL; DH = (H - 2) * DETAIL;
    const F = n => new Float32Array(n);
    u = F(W * H); v = F(W * H); u0 = F(W * H); v0 = F(W * H); p = F(W * H); div = F(W * H); curl = F(W * H);
    r = F(DW * DH); g = F(DW * DH); b = F(DW * DH); r0 = F(DW * DH); g0 = F(DW * DH); b0 = F(DW * DH);
    picture = document.createElement("canvas"); picture.width = DW; picture.height = DH;
    pictureCtx = picture.getContext("2d"); img = pictureCtx.createImageData(DW, DH);
  }

  const at = (x, y) => x + y * W;

  // Next colour of the rainbow, as red/green/blue between 0 and 1
  function nextColour() {
    hue = (hue + HUE_STEP) % 360;
    const f = k => { const t = (k + hue / 30) % 12; return 0.5 - 0.5 * Math.max(-1, Math.min(t - 3, 9 - t, 1)); };
    return [f(0), f(8), f(4)];
  }

  // Places are given from 0 to 1 across (px) and down (py).
  // Water cell x runs from 1 to W-2 inside the walls; colour cell X from 0 to DW-1.
  const waterX = px => 0.5 + px * (W - 2), waterY = py => 0.5 + py * (H - 2);

  // Push the water in a soft round blob (radius in water cells)
  function push(px, py, vx, vy, radius) {
    const cx = waterX(px), cy = waterY(py), reach = Math.ceil(radius * 2.5);
    for (let y = Math.max(1, Math.floor(cy - reach)); y <= Math.min(H - 2, cy + reach); y++) {
      for (let x = Math.max(1, Math.floor(cx - reach)); x <= Math.min(W - 2, cx + reach); x++) {
        const dx = x - cx, dy = y - cy, w = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
        if (w < 0.01) continue;
        u[at(x, y)] += vx * w; v[at(x, y)] += vy * w;
      }
    }
  }

  // Drop colour in a soft round blob (radius in water cells, so it matches the push)
  function paint(px, py, col, radius, amount) {
    const cx = px * DW - 0.5, cy = py * DH - 0.5, rad = radius * DETAIL, reach = Math.ceil(rad * 2.5);
    for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(DH - 1, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(DW - 1, cx + reach); x++) {
        const dx = x - cx, dy = y - cy, q = (dx * dx + dy * dy) / (rad * rad), w = Math.exp(-q * q) * amount;   // a brush with a firmer edge
        if (w < 0.004) continue;
        const i = x + y * DW;
        r[i] += col[0] * w; g[i] += col[1] * w; b[i] += col[2] * w;
      }
    }
  }

  // A tap: a whirlpool. The water spins round the spot (it doesn't shoot off anywhere),
  // and the colour winds into a spiral, like stirring a cup of tea.
  function puff(px, py, col) {
    const radius = Math.max(3, W / 35);
    const turn = Math.random() < 0.5 ? -1 : 1;           // clockwise or anticlockwise
    swirl(px, py, turn * WHIRL_SPEED / (0.43 * radius), radius);
    // colour in the middle, plus two blobs off to the side that get wound into spiral arms
    paint(px, py, col, radius * 0.6, 2.5);
    const a = Math.random() * Math.PI * 2;
    for (const side of [0, Math.PI]) {
      const ox = Math.cos(a + side) * radius * 0.8 / (W - 2), oy = Math.sin(a + side) * radius * 0.8 / (H - 2);
      paint(px + ox, py + oy, col, radius * 0.35, 1.8);
    }
  }

  // Spin the water round a spot (fastest a little way out, still in the very middle and far away)
  function swirl(px, py, spin, radius) {
    const cx = waterX(px), cy = waterY(py), reach = Math.ceil(radius * 2.5);
    for (let y = Math.max(1, Math.floor(cy - reach)); y <= Math.min(H - 2, cy + reach); y++) {
      for (let x = Math.max(1, Math.floor(cx - reach)); x <= Math.min(W - 2, cx + reach); x++) {
        const dx = x - cx, dy = y - cy, w = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
        if (w < 0.01) continue;
        u[at(x, y)] += -dy * spin * w; v[at(x, y)] += dx * spin * w;
      }
    }
  }

  // Walls: water can't flow out of the box
  function walls(f, sideways, upDown) {
    for (let x = 0; x < W; x++) {
      f[at(x, 0)] = upDown ? -f[at(x, 1)] : f[at(x, 1)];
      f[at(x, H - 1)] = upDown ? -f[at(x, H - 2)] : f[at(x, H - 2)];
    }
    for (let y = 0; y < H; y++) {
      f[at(0, y)] = sideways ? -f[at(1, y)] : f[at(1, y)];
      f[at(W - 1, y)] = sideways ? -f[at(W - 2, y)] : f[at(W - 2, y)];
    }
  }

  // Read a water-grid value between cells (blending the four nearest)
  function sample(f, x, y) {
    x = Math.max(0.5, Math.min(W - 1.5, x)); y = Math.max(0.5, Math.min(H - 1.5, y));
    const x0 = x | 0, y0 = y | 0, sx = x - x0, sy = y - y0, j = at(x0, y0);
    return (1 - sy) * ((1 - sx) * f[j] + sx * f[j + 1]) + sy * ((1 - sx) * f[j + W] + sx * f[j + W + 1]);
  }

  // Carry the water along with itself: look back to where this bit of water came from
  function carryWater(dt) {
    u0.set(u); v0.set(v);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = at(x, y), fx = x - dt * u0[i], fy = y - dt * v0[i];
      u[i] = sample(u0, fx, fy); v[i] = sample(v0, fx, fy);
    }
    walls(u, true, false); walls(v, false, true);
  }

  // Carry the colour along with the water, on the finer colour grid
  function carryColour(dt) {
    r0.set(r); g0.set(g); b0.set(b);
    const s = DETAIL;   // colour cells per water cell
    for (let Y = 0; Y < DH; Y++) {
      const wy = 0.5 + (Y + 0.5) / s;
      for (let X = 0; X < DW; X++) {
        const wx = 0.5 + (X + 0.5) / s;
        let fx = X - dt * sample(u, wx, wy) * s, fy = Y - dt * sample(v, wx, wy) * s;
        fx = fx < 0 ? 0 : fx > DW - 1.001 ? DW - 1.001 : fx;
        fy = fy < 0 ? 0 : fy > DH - 1.001 ? DH - 1.001 : fy;
        const x0 = fx | 0, y0 = fy | 0, sx = fx - x0, sy = fy - y0, j = x0 + y0 * DW, i = X + Y * DW;
        const a = (1 - sx) * (1 - sy), bb = sx * (1 - sy), c = (1 - sx) * sy, d = sx * sy;
        r[i] = a * r0[j] + bb * r0[j + 1] + c * r0[j + DW] + d * r0[j + DW + 1];
        g[i] = a * g0[j] + bb * g0[j + 1] + c * g0[j + DW] + d * g0[j + DW + 1];
        b[i] = a * b0[j] + bb * b0[j + 1] + c * b0[j + DW] + d * b0[j + DW + 1];
      }
    }
  }

  // Water can't be squashed: remove any part of the flow that piles water up
  function keepUnsquashed() {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = at(x, y);
      div[i] = -0.5 * (u[i + 1] - u[i - 1] + v[i + W] - v[i - W]);
      p[i] = 0;
    }
    walls(div); walls(p);
    for (let k = 0; k < PRESSURE_ROUNDS; k++) {
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
        const i = at(x, y);
        p[i] = (div[i] + p[i - 1] + p[i + 1] + p[i - W] + p[i + W]) / 4;
      }
      walls(p);
    }
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = at(x, y);
      u[i] -= 0.5 * (p[i + 1] - p[i - 1]);
      v[i] -= 0.5 * (p[i + W] - p[i - W]);
    }
    walls(u, true, false); walls(v, false, true);
  }

  // Give every small swirl a little extra spin, so the water stays lively
  function addSwirl(dt) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = at(x, y);
      curl[i] = 0.5 * (v[i + 1] - v[i - 1] - u[i + W] + u[i - W]);
    }
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = at(x, y);
      let nx = 0.5 * (Math.abs(curl[i + 1]) - Math.abs(curl[i - 1]));
      let ny = 0.5 * (Math.abs(curl[i + W]) - Math.abs(curl[i - W]));
      const len = Math.hypot(nx, ny) + 1e-5;
      nx /= len; ny /= len;
      u[i] += SWIRL * dt * ny * curl[i];
      v[i] -= SWIRL * dt * nx * curl[i];
    }
  }

  function step(dt) {
    addSwirl(dt);
    keepUnsquashed();
    carryWater(dt);
    keepUnsquashed();
    carryColour(dt);
    const fade = Math.exp(-dt / FADE_SECONDS), calm = Math.exp(-dt * SETTLE);
    for (let i = 0; i < W * H; i++) {
      u[i] *= calm; v[i] *= calm;
      // gently hold back water that's going too fast, so lots of taps never make it wild
      const speed = Math.hypot(u[i], v[i]);
      if (speed > TOP_SPEED) { const k = TOP_SPEED / speed; u[i] *= k; v[i] *= k; }
    }
    for (let i = 0; i < DW * DH; i++) { r[i] *= fade; g[i] *= fade; b[i] *= fade; }
  }

  // Turn an amount of colour into a brightness from 0 to 255. The S-shaped curve
  // dims faint haze and firms up edges, so the swirls look crisper.
  function crisp(amount) {
    const c = 1 - Math.exp(-GLOW * amount);
    return 255 * c * c * (3 - 2 * c);
  }

  function draw() {
    const d = img.data;
    for (let i = 0, k = 0; i < DW * DH; i++, k += 4) {
      d[k] = crisp(r[i]); d[k + 1] = crisp(g[i]); d[k + 2] = crisp(b[i]); d[k + 3] = 255;
    }
    pictureCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  }

  let last = performance.now(), busy = 10;   // busy = how long a frame's work takes (milliseconds, averaged)
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    const t0 = performance.now();
    step(dt);
    draw();
    busy = 0.95 * busy + 0.05 * (performance.now() - t0);
    // if this device is struggling, use a slightly coarser colour grid (starts the picture afresh)
    if (busy > 24 && DETAIL > 3) { detailLimit = DETAIL - 1; resize(); busy = 10; }
    requestAnimationFrame(frame);
  }

  // ---- Touch, mouse and keys ----
  const fingers = new Map();      // each finger remembers its colour and where it was
  const place = e => {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) / width, (e.clientY - rect.top) / height];
  };
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = place(e), col = nextColour();
    fingers.set(e.pointerId, { x, y, t: performance.now(), col });
    puff(x, y, col);
    if (hint) hint.classList.add("gone");
    keepScreenOn();
  });
  canvas.addEventListener("pointermove", e => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const [x, y] = place(e), now = performance.now();
    const dt = Math.max(0.008, (now - f.t) / 1000);
    // how far the finger moved, in water cells
    const dx = (x - f.x) * (W - 2), dy = (y - f.y) * (H - 2), dist = Math.hypot(dx, dy);
    if (dist < 0.3) return;
    // follow the finger in small steps so fast strokes leave a smooth trail
    const vx = Math.max(-300, Math.min(300, dx / dt)), vy = Math.max(-300, Math.min(300, dy / dt));
    // A wide band of water slides along with the finger. Where it slides past still water,
    // its edges roll up into rows of little curls.
    const steps = Math.ceil(dist * 2), band = Math.max(3, W / 30);
    const pushX = vx * 0.7 * PUSH / steps, pushY = vy * 0.7 * PUSH / steps;
    const across = [-dy / dist, dx / dist];              // pointing sideways from the stroke
    for (let s = 1; s <= steps; s++) {
      const px = f.x + (x - f.x) * s / steps, py = f.y + (y - f.y) * s / steps;
      push(px, py, pushX, pushY, band);
      paint(px, py, f.col, band * 0.75, 0.3 / Math.sqrt(steps));
      // wobbly edges: tiny random nudges sideways along both edges, so the curls start sooner
      for (const side of [-1, 1]) {
        const ex = px + side * across[0] * band / (W - 2), ey = py + side * across[1] * band / (H - 2);
        const nudge = (Math.random() - 0.5) * WOBBLE * Math.hypot(pushX, pushY);
        push(ex, ey, across[0] * nudge, across[1] * nudge, band * 0.35);
      }
    }
    f.x = x; f.y = y; f.t = now;
  });
  const lift = e => fingers.delete(e.pointerId);
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("contextmenu", e => e.preventDefault());   // no menu on a long press

  window.addEventListener("keydown", e => {               // any key drops a puff somewhere
    if (e.key === "Escape" || e.key === "Tab" || e.metaKey || e.ctrlKey || e.repeat) return;
    puff(0.2 + Math.random() * 0.6, 0.2 + Math.random() * 0.6, nextColour());
    if (hint) hint.classList.add("gone");
  });

  // ---- Full screen ----
  const full = document.getElementById("full");
  const canFull = box.requestFullscreen || box.webkitRequestFullscreen;
  if (!canFull) full.hidden = true;                       // iPhones don't allow it for web pages
  full.addEventListener("click", () => {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else canFull.call(box);
    keepScreenOn();
  });
  const fsChange = () => setTimeout(resize, 50);          // the screen changes size, so start afresh
  document.addEventListener("fullscreenchange", fsChange);
  document.addEventListener("webkitfullscreenchange", fsChange);

  // ---- Keep the phone screen from going dark while it's being played with ----
  let wakeLock = null;
  async function keepScreenOn() {
    if (wakeLock || !("wakeLock" in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } catch (err) { /* not allowed here: never mind */ }
  }

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  // A hidden test hook: swirlsTest.puff(x, y) drops colour at a spot (0 to 1 across and down)
  window.swirlsTest = {
    puff: (x, y) => puff(x, y, nextColour()),
    size: () => ({ water: [W, H], colour: [DW, DH] }),
  };
})();
