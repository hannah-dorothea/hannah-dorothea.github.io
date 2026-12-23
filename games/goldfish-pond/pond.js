// Goldfish pond: a sunny pond seen from above. Touching the water sends out ripples and
// drops a pellet of fish food; the nearest goldfish swims over and gobbles it up.
// No lives, no timer: just a count of how many times the fish have been fed.
(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const box = document.getElementById("box");
  const overlay = document.getElementById("overlay");
  const fedText = document.getElementById("fed");

  // ---- Settings you can play with ----
  const FISH = 5;               // how many goldfish
  const CELLS = 24000;          // how many water cells: more = finer ripples, more work
  const RIPPLE_SPEED = 90;      // water steps per second: lower = slower rings (it was 120)
  const DAMPING = 0.985;        // how slowly ripples die away (closer to 1 = longer)
  const SINK_SECONDS = 9;       // how long a food pellet takes to sink out of reach

  let width = 0, height = 0, ratio = 1, scale = 1;
  let started = false, fed = 0;

  // ======================= The water =======================
  // The water is a grid of cells, each with a height. Every frame, each cell moves towards
  // the average of its neighbours, which makes waves spread out in rings (the "wave
  // equation"). Bumps in the surface bend the light, so the pond bottom looks wobbly
  // underneath them, and slopes facing the sun look brighter.
  let gw = 0, gh = 0, cell = 4;
  let now1, now0;               // the water heights now, and a moment ago
  let bottom;                   // the pond bottom's colours, one per cell
  const water = document.createElement("canvas");
  const wctx = water.getContext("2d");
  let image;

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scale = Math.min(width, height);
    cell = Math.max(2, Math.sqrt(width * height / CELLS));
    gw = Math.ceil(width / cell) + 2; gh = Math.ceil(height / cell) + 2;
    now1 = new Float32Array(gw * gh); now0 = new Float32Array(gw * gh);
    water.width = gw; water.height = gh;
    image = wctx.createImageData(gw, gh);
    paintBottom();
  }

  // A repeatable "random" number, so the pond bottom looks the same every time.
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // The pond bottom: soft green-blue water over sand, with pebbles and some weed.
  function paintBottom() {
    const c = document.createElement("canvas");
    c.width = gw; c.height = gh;
    const b = c.getContext("2d");
    const g = b.createRadialGradient(gw * 0.45, gh * 0.4, 0, gw * 0.5, gh * 0.5, Math.max(gw, gh) * 0.75);
    g.addColorStop(0, "#5fb3a1"); g.addColorStop(0.6, "#3f9488"); g.addColorStop(1, "#2a6f6a");
    b.fillStyle = g; b.fillRect(0, 0, gw, gh);
    seed = 7;
    for (let i = 0; i < 26; i++) {                         // sandy patches
      b.fillStyle = `rgba(214, 196, 140, ${0.08 + rand() * 0.12})`;
      b.beginPath();
      b.ellipse(rand() * gw, rand() * gh, 4 + rand() * gw * 0.12, 3 + rand() * gh * 0.08, rand() * 3, 0, Math.PI * 2);
      b.fill();
    }
    for (let i = 0; i < 90; i++) {                         // pebbles
      const shade = 90 + rand() * 90;
      b.fillStyle = `rgba(${shade + 20}, ${shade + 10}, ${shade - 10}, 0.55)`;
      b.beginPath();
      b.ellipse(rand() * gw, rand() * gh, 0.6 + rand() * 1.8, 0.5 + rand() * 1.3, rand() * 3, 0, Math.PI * 2);
      b.fill();
    }
    b.strokeStyle = "rgba(40, 110, 60, 0.5)";              // weed along the edges
    b.lineCap = "round";
    for (let i = 0; i < 18; i++) {
      const side = rand() < 0.5;
      let x = side ? rand() * gw : (rand() < 0.5 ? 1 : gw - 1);
      let y = side ? (rand() < 0.5 ? 1 : gh - 1) : rand() * gh;
      b.lineWidth = 0.8 + rand();
      b.beginPath(); b.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (rand() - 0.5) * 6; y += (rand() - 0.5) * 6; b.lineTo(x, y); }
      b.stroke();
    }
    bottom = b.getImageData(0, 0, gw, gh).data;
  }

  // Push the water down around a point: a ripple starts there.
  function splash(x, y, strength, radius = 2) {
    const cx = Math.round(x / cell) + 1, cy = Math.round(y / cell) + 1;
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
      const gx = cx + dx, gy = cy + dy;
      if (gx < 1 || gy < 1 || gx >= gw - 1 || gy >= gh - 1) continue;
      const fall = 1 - Math.hypot(dx, dy) / (radius + 1);
      if (fall > 0) now1[gy * gw + gx] += strength * fall;
    }
  }

  function moveWater() {
    for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
      const i = y * gw + x;
      now0[i] = ((now1[i - 1] + now1[i + 1] + now1[i - gw] + now1[i + gw]) / 2 - now0[i]) * DAMPING;
    }
    const t = now0; now0 = now1; now1 = t;                 // swap: "now" becomes "a moment ago"
  }

  let waterTime = 0;
  function drawWater(time) {
    const d = image.data, h = now1;
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x;
        const sx = h[i - 1] - h[i + 1], sy = h[i - gw] - h[i + gw];   // the slope of the surface
        // look at the bottom a little to the side, as if bent by the water (refraction)
        const bx = Math.min(gw - 1, Math.max(0, x + Math.round(sx * 0.25)));
        const by = Math.min(gh - 1, Math.max(0, y + Math.round(sy * 0.25)));
        const b = (by * gw + bx) * 4;
        // sunlight dancing on the bottom ("caustics"): a net of bright wobbly lines, made where
        // two sets of slow waves cross zero; the ripples bend the net too
        const px = x * cell / scale + sx * 0.002, py = y * cell / scale + sy * 0.002;
        const v1 = Math.sin(px * 16 + Math.sin(py * 9 + time * 0.6) * 1.5 + time * 0.8) + Math.sin(py * 14 - time * 0.6);
        const v2 = Math.sin(py * 18 + Math.sin(px * 7 - time * 0.5) * 1.7 - time * 0.7) + Math.sin((px + py) * 10 + time * 0.9);
        const sun = (Math.pow(Math.max(0, 1 - Math.abs(v1) * 1.6), 3) + Math.pow(Math.max(0, 1 - Math.abs(v2) * 1.6), 3)) * 50;
        const light = 1 + (sx - sy) * 0.012;              // slopes facing the sun are brighter
        const o = i * 4;
        d[o]     = bottom[b] * light + sun;
        d[o + 1] = bottom[b + 1] * light + sun * 0.95;
        d[o + 2] = bottom[b + 2] * light + sun * 0.7;
        d[o + 3] = 255;
      }
    }
    wctx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(water, 1, 1, gw - 2, gh - 2, 0, 0, (gw - 2) * cell, (gh - 2) * cell);
  }

  // ======================= Fish food =======================
  const pellets = [];
  function dropFood(x, y) {
    pellets.push({ x, y, born: performance.now() / 1000, drift: (Math.random() - 0.5) * 6 });
    if (pellets.length > 12) pellets.shift();
    sound.plop();
  }

  function drawPellets(time) {
    for (let i = pellets.length - 1; i >= 0; i--) {
      const p = pellets[i], age = time - p.born;
      if (age > SINK_SECONDS) { pellets.splice(i, 1); continue; }
      p.x += p.drift * 0.016 * (1 - age / SINK_SECONDS);
      const sink = age / SINK_SECONDS;                     // 0 floating, 1 at the bottom
      const r = scale * 0.009 * (1 - sink * 0.4);
      ctx.globalAlpha = 1 - sink * 0.6;
      ctx.fillStyle = "#8a5a2b";
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255, 230, 180, 0.6)";          // a little shine
      ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // ======================= Goldfish =======================
  const COLOURS = [
    { body: "#ff8a1f", belly: "#ffd08a", fin: "#ffb35c" },   // classic orange
    { body: "#f2c230", belly: "#fff1b0", fin: "#ffe27a" },   // gold
    { body: "#ff5a36", belly: "#ffc2a8", fin: "#ff9a7a" },   // red
    { body: "#ffffff", belly: "#ffffff", fin: "#ffd9b8", spots: "#ff7a1f" },   // white with orange spots
    { body: "#ff9f43", belly: "#fff3e0", fin: "#ffffff" },   // orange with white fins
  ];
  const fish = [];

  function makeFish() {
    fish.length = 0;
    for (let i = 0; i < FISH; i++) {
      fish.push({
        x: width * (0.2 + Math.random() * 0.6), y: height * (0.2 + Math.random() * 0.6),
        angle: Math.random() * Math.PI * 2, speed: 0,
        size: 1, colour: COLOURS[i % COLOURS.length],
        wag: Math.random() * 10, wander: Math.random() * 100,
        goal: null, gulp: 0,
      });
    }
  }

  function moveFish(dt, time) {
    // each pellet is chased by the nearest fish that isn't already chasing another one
    for (const f of fish) f.goal = null;
    for (const p of pellets) {
      let best = null, bestD = Infinity;
      for (const f of fish) {
        if (f.goal) continue;
        const d = Math.hypot(f.x - p.x, f.y - p.y);
        if (d < bestD) { bestD = d; best = f; }
      }
      if (best) best.goal = p;
    }
    for (const f of fish) {
      const len = scale * 0.09 * f.size;
      let tx, ty, want;
      if (f.goal) {                                        // food! swim to it, quickly
        tx = f.goal.x; ty = f.goal.y; want = scale * 0.32;
      } else {                                             // otherwise wander lazily
        f.wander += dt * 0.25;
        tx = width * (0.5 + 0.38 * Math.sin(f.wander * 0.9 + f.wag));
        ty = height * (0.5 + 0.36 * Math.sin(f.wander * 1.3 + f.wag * 2));
        want = scale * 0.07;
      }
      // turn gently towards the target, and keep away from the edges
      let target = Math.atan2(ty - f.y, tx - f.x);
      const edge = len * 0.8;
      if (f.x < edge) target = 0; else if (f.x > width - edge) target = Math.PI;
      if (f.y < edge) target = Math.PI / 2; else if (f.y > height - edge) target = -Math.PI / 2;
      let turn = target - f.angle;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      f.angle += Math.max(-1, Math.min(1, turn)) * dt * (f.goal ? 3.2 : 1.4);
      f.speed += (want - f.speed) * Math.min(1, dt * 2);
      f.x += Math.cos(f.angle) * f.speed * dt;
      f.y += Math.sin(f.angle) * f.speed * dt;
      f.wag += dt * (3 + f.speed / scale * 25);
      if (f.speed > scale * 0.12 && Math.random() < 0.3) splash(f.x, f.y, -1.5, 1);   // a little wake
      // close enough to eat?
      if (f.goal) {
        const mouthX = f.x + Math.cos(f.angle) * len * 0.45, mouthY = f.y + Math.sin(f.angle) * len * 0.45;
        if (Math.hypot(mouthX - f.goal.x, mouthY - f.goal.y) < len * 0.3) {
          pellets.splice(pellets.indexOf(f.goal), 1);
          f.goal = null; f.gulp = 0.35;
          f.size = Math.min(1.35, f.size + 0.02);          // a fed fish grows, just a little
          fed++; fedText.textContent = fed;
          splash(mouthX, mouthY, -5, 2);
          sound.bloop(f.size);
        }
      }
      f.gulp = Math.max(0, f.gulp - dt);
    }
  }

  function drawFish(f) {
    const len = scale * 0.09 * f.size, w = len * 0.32;
    const wag = Math.sin(f.wag) * 0.35;
    const c = f.colour;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    // shadow on the pond bottom
    ctx.fillStyle = "rgba(0, 40, 40, 0.22)";
    ctx.beginPath(); ctx.ellipse(len * 0.08, len * 0.18, len * 0.45, w * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    // tail: a soft two-lobed fin that swishes from side to side
    ctx.save();
    ctx.translate(-len * 0.4, 0);
    ctx.rotate(wag);
    ctx.fillStyle = c.fin; ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-len * 0.25, -w * 1.6, -len * 0.42, -w * 1.2);
    ctx.quadraticCurveTo(-len * 0.3, 0, -len * 0.42, w * 1.2);
    ctx.quadraticCurveTo(-len * 0.25, w * 1.6, 0, 0);
    ctx.fill();
    ctx.restore();
    // side fins
    ctx.fillStyle = c.fin; ctx.globalAlpha = 0.75;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(len * 0.1, side * w * 0.95, len * 0.12, w * 0.35, side * (0.6 + wag * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // body: plump at the front, narrowing to the tail
    const grad = ctx.createLinearGradient(0, -w, 0, w);
    grad.addColorStop(0, c.body); grad.addColorStop(0.5, c.belly); grad.addColorStop(1, c.body);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.bezierCurveTo(len * 0.45, -w * 1.1, -len * 0.1, -w * 1.15, -len * 0.42, 0);
    ctx.bezierCurveTo(-len * 0.1, w * 1.15, len * 0.45, w * 1.1, len * 0.5, 0);
    ctx.fill();
    if (c.spots) {                                         // spotty fish
      ctx.fillStyle = c.spots;
      ctx.beginPath(); ctx.ellipse(len * 0.15, -w * 0.3, len * 0.12, w * 0.45, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-len * 0.15, w * 0.25, len * 0.1, w * 0.35, -0.4, 0, Math.PI * 2); ctx.fill();
    }
    // back fin, a darker stripe along the top
    ctx.strokeStyle = c.fin; ctx.lineWidth = w * 0.3; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(len * 0.2, 0); ctx.quadraticCurveTo(-len * 0.05, wag * w * 0.5, -len * 0.3, 0); ctx.stroke();
    // eyes, and a mouth that opens when it gulps
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(len * 0.34, side * w * 0.55, w * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1d1d1d";
      ctx.beginPath(); ctx.arc(len * 0.37, side * w * 0.58, w * 0.14, 0, Math.PI * 2); ctx.fill();
    }
    if (f.gulp > 0) {
      ctx.fillStyle = "#7a2a10";
      ctx.beginPath(); ctx.ellipse(len * 0.5, 0, w * 0.15, w * 0.28 * (f.gulp / 0.35), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ======================= Lily pads =======================
  // A few pads floating at the edges; they bob gently on the ripples.
  let pads = [];
  function makePads() {
    seed = 21;
    pads = [[0.06, 0.12], [0.93, 0.2], [0.1, 0.88], [0.88, 0.9], [0.5, 0.05]].map(([x, y], k) => ({
      x: width * x, y: height * y, r: scale * (0.07 + rand() * 0.04), turn: rand() * 6.28, flower: k === 1 || k === 2,
    }));
  }
  function drawPads(time) {
    for (const p of pads) {
      const gx = Math.round(p.x / cell) + 1, gy = Math.round(p.y / cell) + 1;
      const bob = gx > 0 && gy > 0 && gx < gw && gy < gh ? now1[gy * gw + gx] * 0.02 : 0;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      ctx.rotate(p.turn + Math.sin(time * 0.3 + p.turn) * 0.05);
      ctx.fillStyle = "rgba(0, 40, 30, 0.25)";             // shadow
      ctx.beginPath(); ctx.arc(p.r * 0.08, p.r * 0.12, p.r, 0.25, Math.PI * 2); ctx.lineTo(p.r * 0.08, p.r * 0.12); ctx.fill();
      ctx.fillStyle = "#4f9a3c";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, p.r, 0.25, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(200, 240, 170, 0.35)"; ctx.lineWidth = 1;
      for (let k = 0; k < 7; k++) {                        // veins
        const a = 0.25 + k * 0.85;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * p.r * 0.9, Math.sin(a) * p.r * 0.9); ctx.stroke();
      }
      if (p.flower) {                                      // a pink water lily
        for (let k = 0; k < 8; k++) {
          ctx.save(); ctx.rotate(k * Math.PI / 4);
          ctx.fillStyle = k % 2 ? "#ffd1e3" : "#ffb3cf";
          ctx.beginPath(); ctx.ellipse(p.r * 0.28, 0, p.r * 0.3, p.r * 0.12, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "#ffd84a";
        ctx.beginPath(); ctx.arc(0, 0, p.r * 0.12, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  // ======================= Sound =======================
  // Everything is made live by the browser's synthesiser, like the timer music.
  let ac = null, musicOut = null, musicOn = true, musicTimer = null;
  const sound = {
    start() {
      if (ac) return;
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      musicOut = ac.createGain(); musicOut.gain.value = musicOn ? 0.5 : 0; musicOut.connect(ac.destination);
      music.start();
    },
    note(freq, when, len, vol, type = "sine", out = ac.destination, slideTo = 0) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, when);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, when + len * 0.6);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(vol, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, when + len);
      o.connect(g).connect(out); o.start(when); o.stop(when + len + 0.05);
    },
    plop() { if (ac) this.note(500, ac.currentTime, 0.18, 0.12, "sine", ac.destination, 180); },
    bloop(size) {                                          // a cheerful rising "bloop"
      if (!ac) return;
      const base = 300 / size, t = ac.currentTime;
      this.note(base, t, 0.22, 0.3, "sine", ac.destination, base * 2.4);
      this.note(base * 2, t + 0.08, 0.18, 0.12, "triangle", ac.destination, base * 3);
    },
  };

  // Calm music: soft chords and a gentle music-box melody on the five-note (pentatonic)
  // scale, so every note sounds nice with every other. The melody uses a repeatable
  // "random" pattern, so it's the same tune for everyone.
  const music = {
    step: 0, next: 0,
    chords: [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59]],   // C, A minor, F, G
    scale: [60, 62, 64, 67, 69, 72, 74, 76],
    start() {
      this.step = 0; this.next = ac.currentTime + 0.1;
      musicTimer = setInterval(() => this.tick(), 50);
    },
    tick() {
      const beat = 60 / 72 / 2;                           // 72 beats a minute, in half-beats
      while (this.next < ac.currentTime + 0.3) {
        const s = this.step, t = this.next, bar = Math.floor(s / 8) % 4;
        const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
        if (s % 8 === 0) for (const n of this.chords[bar]) sound.note(mtof(n), t, beat * 8.5, 0.05, "triangle", musicOut);
        const r = Math.abs(Math.sin(s * 12.9898) * 43758.5453) % 1;
        if (s % 2 === 0 || r > 0.7) {
          const note = this.scale[Math.floor(Math.abs(Math.sin(s * 78.233) * 9631.7) % this.scale.length)];
          sound.note(mtof(note + 12), t, beat * 3, 0.06, "sine", musicOut);
          sound.note(mtof(note + 24), t, beat * 1.2, 0.015, "sine", musicOut);   // a little sparkle on top
        }
        this.step = (this.step + 1) % 64;                 // the tune repeats every 8 bars
        this.next += beat;
      }
    },
  };

  const musicButton = document.getElementById("music");
  musicButton.addEventListener("click", () => {
    musicOn = !musicOn;
    musicButton.textContent = musicOn ? "🎵 Music on" : "🎵 Music off";
    musicButton.setAttribute("aria-pressed", musicOn);
    if (musicOut) musicOut.gain.setTargetAtTime(musicOn ? 0.5 : 0, ac.currentTime, 0.2);
  });

  // ======================= Touch =======================
  const fingers = new Map();
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (!started) return;
    const p = point(e);
    fingers.set(e.pointerId, p);
    splash(p.x, p.y, -18, 3);
    dropFood(p.x, p.y);
  });
  // Dragging a finger stirs the water. On a computer, just moving the mouse (or sliding on
  // the trackpad) over the water stirs it gently too, so little hands needn't click and drag.
  let hover = null;
  canvas.addEventListener("pointermove", e => {
    if (!started) return;
    const held = fingers.get(e.pointerId);
    const mouse = e.pointerType === "mouse" && !held;
    const last = held || hover;
    const p = point(e);
    if (mouse) hover = p;
    if (!last) return;
    const d = Math.hypot(p.x - last.x, p.y - last.y);
    if (d > scale * 0.3) return;                           // the mouse just came back in from elsewhere
    const steps = Math.ceil(d / cell);
    const strength = mouse ? -2 : -3;
    for (let k = 1; k <= steps; k++) splash(last.x + (p.x - last.x) * k / steps, last.y + (p.y - last.y) * k / steps, strength, 2);
    if (held) fingers.set(e.pointerId, p);
  });
  canvas.addEventListener("pointerleave", () => { hover = null; });
  const lift = e => fingers.delete(e.pointerId);
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("contextmenu", e => e.preventDefault());

  document.getElementById("play").addEventListener("click", () => {
    overlay.hidden = true; started = true;
    sound.start();
    keepScreenOn();
  });

  // ---- Full screen ----
  const full = document.getElementById("full");
  const canFull = box.requestFullscreen || box.webkitRequestFullscreen;
  if (!canFull) full.hidden = true;                       // iPhones don't allow it for web pages
  full.addEventListener("click", () => {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else canFull.call(box);
  });
  const fsChange = () => setTimeout(() => { resize(); makeFish(); makePads(); pellets.length = 0; }, 50);
  document.addEventListener("fullscreenchange", fsChange);
  document.addEventListener("webkitfullscreenchange", fsChange);

  // ---- Keep the phone screen on while playing ----
  let wakeLock = null;
  async function keepScreenOn() {
    if (wakeLock || !("wakeLock" in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } catch (err) { /* not allowed here: never mind */ }
  }
  // the music stops when the page is hidden, and comes back with it
  document.addEventListener("visibilitychange", () => {
    if (!ac) return;
    if (document.hidden) ac.suspend(); else { ac.resume(); keepScreenOn(); }
  });

  // ======================= Every frame =======================
  let last = performance.now() / 1000;
  function frame() {
    const time = performance.now() / 1000;
    const dt = Math.min(0.05, time - last);
    last = time;
    waterTime += dt * RIPPLE_SPEED;                         // move the water on by however many
    let steps = 0;                                         // steps are due (at most 4, in case the
    while (waterTime >= 1 && steps < 4) { moveWater(); waterTime -= 1; steps++; }   // page was hidden)
    moveFish(dt, time);
    drawWater(time);
    drawPellets(time);
    for (const f of fish) drawFish(f);
    drawPads(time);
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => { resize(); makePads(); });
  resize(); makeFish(); makePads();
  requestAnimationFrame(frame);

  // A hidden test hook: pondTest.tap(x, y) acts like a touch; pondTest.info() says what's happening.
  window.pondTest = {
    tap: (x, y) => { splash(x, y, -18, 3); dropFood(x, y); },
    start: () => { overlay.hidden = true; started = true; },
    info: () => ({ fed, pellets: pellets.length, fish: fish.map(f => [Math.round(f.x), Math.round(f.y)]) }),
  };
})();
