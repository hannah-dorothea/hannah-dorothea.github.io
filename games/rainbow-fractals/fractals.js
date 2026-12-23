// Rainbow fractals: touch the screen and a glowing pencil starts drawing from your fingertip.
// It slowly follows a curve that wraps around every swirl and spiral at the edge of the
// Mandelbrot set, in one colour on black. A new touch starts a new drawing in the next colour
// of the rainbow, while the old one fades slowly away.
(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const box = document.getElementById("box");
  const hint = document.getElementById("hint");

  // ---- Settings you can play with ----
  const SPEED = 120;            // how fast the pencil draws, in screen pixels a second
  const HUE_STEP = 30;          // how far round the rainbow (out of 360) each new touch moves
  const FADE_SECONDS = 4;       // how long an old drawing takes to fade away
  const MAX_DRAWINGS = 6;       // more than this at once, and the oldest starts fading
  const LINE_WIDTH = 2;         // thickness of the pencil line
  const ZOOM = 1.1;             // how big the picture is, compared with the screen
  const WHOLE = 0.9;            // how big whole shapes are, compared with the shorter side of the screen

  // The drawings are worked out in advance by make-drawings.mjs and saved in drawings/.
  // Each is a list of points along a curve that wraps around the edge of the Mandelbrot set.

  let width = 0, height = 0, ratio = 1;
  const ready = [];             // the pencil lines worked out so far
  const drawings = [];          // oldest first; the last one is the newest
  let hue = Math.random() * 360;

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // ---- Choosing a fractal, and downloading its drawings ----
  // drawings/index.json lists the fractal families, each with its drawings. Only the chosen
  // family's drawings are downloaded, and each only once.
  const choose = document.getElementById("family");
  const about = document.getElementById("about");
  let families = [];
  let family = null;
  const loaded = {};            // family id → its drawings, once downloaded

  function useFamily(id) {
    family = families.find(f => f.id === id) || families[0];
    choose.value = family.id;
    about.textContent = family.about;
    try { localStorage.setItem("rainbowFractals.family", family.id); } catch (err) { /* private mode: fine */ }
    drawings.length = 0;                                  // clear the screen for the new fractal
    ready.length = 0;
    if (loaded[family.id]) { ready.push(...loaded[family.id]); return; }
    if (hint) { hint.textContent = "Getting the drawings ready…"; hint.classList.remove("gone"); }
    const wanted = family;
    Promise.all(family.drawings.map(item =>
      fetch("drawings/" + item.file).then(r => r.arrayBuffer()).then(bytes => {
        const raw = new Uint16Array(bytes);
        const line = new Float32Array(raw.length);
        for (let k = 0; k < raw.length; k++) line[k] = raw[k] / 65535;   // back to fractions of the picture
        return { spot: item, line, jumpAt: item.jumpAt, length: item.length };
      })
    )).then(list => {
      loaded[wanted.id] = list;
      if (family !== wanted) return;                      // chosen something else meanwhile
      ready.push(...list);
      if (hint) hint.textContent = "Touch the screen";
    });
  }

  fetch("drawings/index.json").then(r => r.json()).then(list => {
    families = list;
    for (const f of families) choose.add(new Option(f.name, f.id));
    let saved = null;
    try { saved = localStorage.getItem("rainbowFractals.family"); } catch (err) { /* fine */ }
    useFamily(saved);
  });
  choose.addEventListener("change", () => { useFamily(choose.value); choose.blur(); });

  // ---- Starting a drawing ----
  // Each drawing has its own hidden canvas. The pencil adds a little more line to it every
  // frame, so nothing already drawn has to be drawn again.
  function start(x, y, picture) {
    if (ready.length === 0) return;                       // lines not ready yet
    picture = picture || ready[Math.floor(Math.random() * ready.length)];
    hue = (hue + HUE_STEP) % 360;

    const layer = document.createElement("canvas");
    layer.width = canvas.width; layer.height = canvas.height;
    const lctx = layer.getContext("2d");
    // close-ups fill the screen; whole shapes (like the snowflake) are drawn small enough to fit
    const size = family && family.whole ? Math.min(width, height) * WHOLE : Math.max(width, height) * ZOOM;
    const turn = Math.random() * Math.PI * 2;
    // the picture's starting point goes under the finger
    lctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    lctx.translate(x, y);
    lctx.rotate(turn);
    lctx.scale(size, size);
    lctx.translate(-picture.line[0], -picture.line[1]);
    lctx.lineCap = lctx.lineJoin = "round";

    drawings.push({
      picture, layer, lctx, size, hue, x, y, turn,
      point: 0,                                           // how many points of the line are drawn
      last: performance.now() / 1000,
      fadeFrom: null,                                     // when it started fading
    });
    // too many at once: the oldest one that isn't fading yet starts to fade
    const active = drawings.filter(d => d.fadeFrom === null);
    if (active.length > MAX_DRAWINGS) active[0].fadeFrom = performance.now() / 1000;
    if (hint) hint.classList.add("gone");
  }

  // Move the pencil on: draw the next bit of line onto the drawing's own canvas.
  // distance: how far to go, in screen pixels.
  function pencil(d, distance) {
    const line = d.picture.line, points = line.length / 2;
    if (d.point >= points - 1) return;
    let budget = distance / d.size;                       // in picture units
    const c = d.lctx;
    c.beginPath();
    c.moveTo(line[d.point * 2], line[d.point * 2 + 1]);
    while (budget > 0 && d.point < points - 1) {
      const i = d.point + 1;
      if (i === d.picture.jumpAt) {                       // end of one direction: lift the pencil, back to the start
        d.point = i;
        c.moveTo(line[i * 2], line[i * 2 + 1]);
        continue;
      }
      const step = Math.hypot(line[i * 2] - line[d.point * 2], line[i * 2 + 1] - line[d.point * 2 + 1]);
      const t = tip(d, i);
      const onScreen = t.x > -10 && t.x < width + 10 && t.y > -10 && t.y < height + 10;
      budget -= onScreen ? step : step / 15;             // hurry through the parts off the screen
      c.lineTo(line[i * 2], line[i * 2 + 1]);
      d.point = i;
    }
    c.strokeStyle = `hsla(${d.hue}, 100%, 55%, 0.2)`;     // a narrow glow...
    c.lineWidth = (LINE_WIDTH * 2.2) / d.size;
    c.stroke();
    c.strokeStyle = `hsl(${d.hue}, 100%, 62%)`;           // ...and the line itself
    c.lineWidth = LINE_WIDTH / d.size;
    c.stroke();
  }

  // Where the pencil tip is now, on the screen.
  function tip(d, point = d.point) {
    const line = d.picture.line, k = point * 2;
    const dx = (line[k] - line[0]) * d.size, dy = (line[k + 1] - line[1]) * d.size;
    const cos = Math.cos(d.turn), sin = Math.sin(d.turn);
    return { x: d.x + dx * cos - dy * sin, y: d.y + dx * sin + dy * cos };
  }

  // ---- Drawing the screen ----
  function draw() {
    const now = performance.now() / 1000;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < drawings.length; i++) {
      const d = drawings[i];
      const newest = i === drawings.length - 1;
      const finished = d.point >= d.picture.line.length / 2 - 1;
      if (d.fadeFrom === null) {
        pencil(d, SPEED * Math.min(0.1, now - d.last));
        const t = tip(d);
        const offScreen = t.x < 0 || t.x > width || t.y < 0 || t.y > height;
        // an older drawing fades once its pencil has gone off the screen (or it has finished)
        if (!newest && (offScreen || finished)) d.fadeFrom = now;
      }
      d.last = now;
      const left = d.fadeFrom === null ? 1 : 1 - (now - d.fadeFrom) / FADE_SECONDS;
      if (left <= 0) { drawings.splice(i, 1); i--; continue; }
      ctx.globalAlpha = left;
      ctx.drawImage(d.layer, 0, 0, width, height);
      ctx.globalAlpha = 1;
      if (d.fadeFrom === null && !finished) {
        const t = tip(d);                                 // the glowing pencil tip
        const g = ctx.createRadialGradient(t.x, t.y, 0, t.x, t.y, 10);
        g.addColorStop(0, "rgba(255,255,255,0.95)");
        g.addColorStop(0.3, `hsla(${d.hue}, 100%, 70%, 0.6)`);
        g.addColorStop(1, `hsla(${d.hue}, 100%, 60%, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(t.x - 10, t.y - 10, 20, 20);
      }
    }
    requestAnimationFrame(draw);
  }

  // ---- Touch, mouse and keys ----
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    start(e.clientX - rect.left, e.clientY - rect.top);
    keepScreenOn();
  });
  canvas.addEventListener("contextmenu", e => e.preventDefault());   // no menu on a long press

  window.addEventListener("keydown", e => {               // any key starts a drawing somewhere
    if (e.key === "Escape" || e.key === "Tab" || e.metaKey || e.ctrlKey || e.repeat) return;
    start(width * (0.2 + Math.random() * 0.6), height * (0.2 + Math.random() * 0.6));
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
  // the screen changes size, so start afresh
  const fsChange = () => setTimeout(() => { resize(); drawings.length = 0; }, 50);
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
  requestAnimationFrame(draw);

  // A hidden test hook for checking the drawings:
  //   fractalsTest.ready()         how many lines are worked out
  //   fractalsTest.start(x, y, name)  starts drawing that line (or a random one) from (x, y)
  //   fractalsTest.jump(pixels)    moves the pencil on by this many screen pixels at once
  //   fractalsTest.info()          which line, and how long it is on screen
  window.fractalsTest = {
    ready: () => ready.length,
    start: (x, y, name) => start(x, y, name === undefined ? undefined : ready.find(r => r.spot.name === name)),
    lines: () => ready,
    family: id => useFamily(id),
    jump: px => drawings.length && pencil(drawings[drawings.length - 1], px),
    info: () => drawings.map(d => ({ name: d.picture.spot.name, point: d.point, fading: d.fadeFrom !== null })),
  };
})();
