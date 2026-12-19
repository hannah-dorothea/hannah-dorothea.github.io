// Watch out Camel! A gentle jumping game for little ones, on Hannah's website.
// There are no lives and no way to lose: bumping a bee just makes it buzz away.
// Part 1: the journey and the rules. Part 2: drawing, sounds and controls.

// ---------- Part 1: the journey and the rules ----------

const W = 800, H = 450, GROUND = 380;      // the game's own size; it's scaled to fit the screen
const CAMEL_X = 170;                        // where Camel stays on the screen
const SPEED = 110;                          // how fast Camel walks (slow, for little ones)
const JUMP = -700, GRAVITY = 1000;          // a big, floaty jump
const BUMPS = 12;                           // how many bees and wasps on the way to the zoo
const IDEAL = SPEED * (-JUMP / GRAVITY);    // jump this far before a bee to sail right over it

// A "random" number maker that gives the same numbers every time.
function seededRandom(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Lays out the journey: bees on the grass, city buildings, signposts, the zoo gate and Camel's house.
function makeJourney() {
  const rnd = seededRandom(2027);
  const between = (a, b) => a + (b - a) * rnd();
  const bugs = [];
  let x = 750;
  for (let i = 0; i < BUMPS; i++) {
    bugs.push({ x, kind: rnd() < 0.5 ? "bee" : "wasp", flower: ["#ff7eb6", "#8fd3ff", "#ffffff", "#c79bff"][i % 4],
                done: false, cleared: false, fly: 0, phase: rnd() * 6 });
    x += between(480, 680);
  }
  const gate = x + 250;
  const signs = [0.25, 0.5, 0.75].map(f => ({ x: Math.round(gate * f / 10) * 10 + 230, left: 3 - [0.25, 0.5, 0.75].indexOf(f) }));
  // two rows of buildings: far away (move slowly) and near (move faster)
  const far = [], near = [];
  for (let bx = -100; bx < gate * 0.3 + W; bx += between(70, 110)) {
    far.push({ x: bx, w: between(60, 100), h: between(110, 210), c: ["#c9d7f2", "#f2d4c9", "#d8ecd0", "#efe3bf", "#e1d0ee"][Math.floor(rnd() * 5)] });
  }
  const cityEnd = gate - 1100;               // the city stops here, then it's park and the zoo
  for (let bx = -100; bx < cityEnd * 0.6; bx += between(130, 190)) {
    near.push({ x: bx, w: between(100, 150), h: between(90, 160), c: ["#ff9f7a", "#ffd166", "#7fc8f8", "#a0e8af", "#f4a6d7", "#ffb4a2"][Math.floor(rnd() * 6)],
                awning: rnd() < 0.6, tree: rnd() < 0.5 });
  }
  const house = gate + 420;                 // Camel's house, inside the zoo: the journey ends at its door
  return { bugs, gate, house, signs, far, near, cityEnd, saidZoo: false };
}

// The camel's jump helper: if a little one taps a bit early, wait and jump at just the right moment.
const HELP = 70;                            // how far ahead the "Jump!" bubble shows (about half a second)
function shouldWait(dist) { return dist > IDEAL && dist < IDEAL + HELP; }

// ---------- Part 2: the page ----------
if (typeof document !== "undefined") {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const againBtn = document.getElementById("again");
  const musicBtn = document.getElementById("music");
  const fullBtn = document.getElementById("full");
  const box = document.querySelector(".game-box");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const FONT = "'Chalkboard SE', 'Comic Sans MS', 'Marker Felt', system-ui, sans-serif";

  let state = "title";          // title, walking, arriving, zoo
  let journey = makeJourney();
  let camX = 0, time = 0, stars = 0;
  const camel = { y: 0, vy: 0, onGround: true, step: 0, wantsJump: false };
  let bubble = null;            // what Camel is saying: { text, until }
  let pops = [], confetti = [], balloons = [], drops = [], fade = 0, zooTime = 0;

  // ----- Sounds and circus music, made by the browser (no sound files needed) -----
  let audio = null, musicOn = localStorage.getItem("camelGame.music") !== "off", nextNote = 0, noteIndex = 0, musicTimer = null;
  function sound() {
    if (!audio) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; audio = new A(); }
    if (audio.state === "suspended") audio.resume();
    return audio;
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function tone(freq, start, dur, type, vol, slideTo) {
    const a = sound(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(vol, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(a.destination); o.start(start); o.stop(start + dur + 0.05);
  }
  const now = () => (sound() ? audio.currentTime : 0);
  const sfx = {
    boing: () => tone(260, now(), 0.3, "sine", 0.25, 640),
    yay: () => { tone(hz(76), now(), 0.15, "triangle", 0.25); tone(hz(84), now() + 0.1, 0.3, "triangle", 0.25); },
    buzz: () => { const t = now(); for (let i = 0; i < 6; i++) tone(170 + (i % 2) * 30, t + i * 0.06, 0.07, "sawtooth", 0.07); },
    fanfare: () => { const t = now(); [60, 64, 67, 72, 67, 72].forEach((m, i) => tone(hz(m), t + i * 0.14, i === 5 ? 0.6 : 0.16, "square", 0.12)); },
    pop: m => tone(hz(m), now(), 0.25, "triangle", 0.25, hz(m + 7)),
  };

  // An original oom-pah circus tune: [note, beats]. 60 is middle C.
  const TUNE = [
    [67, .5], [68, .5], [69, 1], [72, 1], [69, .5], [67, .5], [64, 1], [65, .5], [66, .5], [67, 2],
    [72, .5], [71, .5], [72, .5], [74, .5], [76, 1], [72, 1], [74, .5], [72, .5], [71, .5], [69, .5], [67, 2],
    [65, .5], [64, .5], [65, .5], [67, .5], [69, 1], [65, 1], [67, .5], [66, .5], [67, .5], [69, .5], [71, 1], [67, 1],
    [72, .5], [74, .5], [76, .5], [77, .5], [79, 1], [76, 1], [74, .5], [71, .5], [67, .5], [71, .5], [72, 2],
  ];
  // One chord per bar of 2 beats: C, G or F.
  const CHORDS = ["C", "C", "C", "G", "C", "C", "G", "C", "F", "F", "G", "G", "C", "C", "G", "C"];
  const CHORD_NOTES = { C: [48, 55, [60, 64, 67]], G: [43, 50, [59, 62, 67]], F: [41, 48, [60, 65, 69]] };
  const BEAT = 60 / 132;
  let tuneTime = 0;               // position in the tune, in beats
  function scheduleMusic() {
    if (!musicOn || !audio) return;
    while (nextNote < audio.currentTime + 0.15) {
      // oom-pah: a low "oom" on every beat and a short "pah" chord in between
      const beatNo = Math.round(tuneTime * 2) / 2;
      if (beatNo % 1 === 0) {
        const bar = Math.floor(beatNo / 2) % CHORDS.length, [root, fifth] = CHORD_NOTES[CHORDS[bar]];
        tone(hz(beatNo % 2 === 0 ? root : fifth), nextNote, 0.22, "triangle", 0.22);
      } else {
        const bar = Math.floor(beatNo / 2) % CHORDS.length;
        for (const m of CHORD_NOTES[CHORDS[bar]][2]) tone(hz(m), nextNote, 0.09, "square", 0.025);
      }
      // the tune on top
      if (Math.abs(tuneTime - melodyAt) < 0.001) {
        const [m, beats] = TUNE[noteIndex];
        tone(hz(m), nextNote, beats * BEAT * 0.9, "square", 0.05);
        tone(hz(m + 12), nextNote, beats * BEAT * 0.6, "triangle", 0.03);   // a bit of sparkle
        melodyAt += beats; noteIndex++;
        if (noteIndex >= TUNE.length) { noteIndex = 0; }
      }
      tuneTime += 0.5; nextNote += BEAT / 2;
      if (tuneTime >= 32) { tuneTime -= 32; melodyAt -= 32; }
    }
  }
  let melodyAt = 0;
  function startMusic() {
    if (!musicOn || !sound() || musicTimer) return;
    nextNote = audio.currentTime + 0.1; tuneTime = 0; melodyAt = 0; noteIndex = 0;
    musicTimer = setInterval(scheduleMusic, 25);
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = null; }
  function showMusicButton() { musicBtn.textContent = musicOn ? "🎵 Music on" : "🔇 Music off"; musicBtn.setAttribute("aria-pressed", musicOn); }
  musicBtn.onclick = () => {
    musicOn = !musicOn; localStorage.setItem("camelGame.music", musicOn ? "on" : "off");
    showMusicButton();
    if (musicOn && state !== "title") startMusic(); else stopMusic();
    musicBtn.blur();
  };
  showMusicButton();

  // ----- Playing -----
  function start() {
    journey = makeJourney();
    camX = 0; stars = 0; fade = 0; zooTime = 0;
    camel.y = 0; camel.vy = 0; camel.onGround = true; camel.wantsJump = false;
    pops = []; confetti = []; balloons = []; drops = [];
    bubble = { text: "I'm lost! Where is the zoo?", until: time + 3.5 };
    overlay.hidden = true; againBtn.hidden = true;
    if (document.activeElement) document.activeElement.blur();   // so every key goes to Camel again
    state = "walking";
    sound(); startMusic();
  }

  function nextBug() { return journey.bugs.find(b => !b.done && b.x > camX + CAMEL_X - 40); }

  function doJump() {
    camel.vy = JUMP; camel.onGround = false; camel.wantsJump = false; sfx.boing();
  }

  function press() {
    if (state === "title") { start(); return; }
    if (state !== "walking") return;
    camel.wantsJump = true;       // the helper below decides exactly when
  }

  function update(dt) {
    time += dt;
    pops = pops.filter(p => (p.t += dt) < 1);
    drops = drops.filter(d => { d.t += dt; d.x += d.vx * dt; d.vy += 600 * dt; d.y += d.vy * dt; return d.t < 1.5; });
    if (state === "title") { camel.step += dt * 2; return; }
    if (state === "zoo") { updateZoo(dt); return; }

    // walking along the grass
    camX += SPEED * dt;
    if (camel.onGround) camel.step += dt * 9;
    const bug = nextBug(), dist = bug ? bug.x - (camX + CAMEL_X) : Infinity;
    if (camel.wantsJump && camel.onGround && !(bug && shouldWait(dist))) doJump();
    if (!camel.onGround) {
      camel.vy += GRAVITY * dt; camel.y += camel.vy * dt;
      if (camel.y >= 0) { camel.y = 0; camel.vy = 0; camel.onGround = true; }
    }

    for (const b of journey.bugs) {
      if (b.fly > 0) b.fly += dt;
      if (b.done) continue;
      const d = b.x - (camX + CAMEL_X);
      if (Math.abs(d) < 46 && -camel.y < 50) {
        // bumped: the bee buzzes away, nobody is hurt, Camel keeps going
        b.done = true; b.fly = 0.001; sfx.buzz();
        bubble = { text: "Oops! Sorry, bee!", until: time + 1.5 };
      } else if (d < -50) {
        b.done = true; b.cleared = true; stars++; sfx.yay();
        pops.push({ x: CAMEL_X, y: GROUND - 170, t: 0, text: ["Yay!", "Hooray!", "Good jumping!", "Wheee!"][stars % 4] });
      }
    }
    if (state === "walking" && !journey.saidZoo && camX + CAMEL_X >= journey.gate - 60) {
      journey.saidZoo = true; bubble = { text: "The zoo! There's my house!", until: time + 3 };
    }
    if (state === "walking" && camX + CAMEL_X >= journey.house) { state = "arriving"; fade = 0.001; sfx.fanfare(); }
    if (state === "arriving") {
      fade += dt;
      if (fade >= 0.8) { state = "zoo"; zooTime = 0; againBtn.hidden = false; }
    }
  }

  // ----- Drawing the city -----
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function ellipse(x, y, rx, ry, colour, rot = 0) { ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, 7); ctx.fill(); }

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, "#74c6ff"); g.addColorStop(1, "#fff1c9");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ellipse(700, 70, 34, 34, "#ffe15a");
    ctx.strokeStyle = "#ffd23f"; ctx.lineWidth = 4;
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5 + time * 0.3;
      ctx.beginPath(); ctx.moveTo(700 + Math.cos(a) * 44, 70 + Math.sin(a) * 44); ctx.lineTo(700 + Math.cos(a) * 58, 70 + Math.sin(a) * 58); ctx.stroke();
    }
    for (const [cx, cy, s] of [[80, 70, 1], [330, 50, .8], [560, 100, 1.1], [900, 60, .9]]) {
      const x = ((cx - camX * 0.1) % 1000 + 1000) % 1000 - 100;
      for (const [dx, dy, r] of [[0, 0, 20], [22, -9, 24], [46, 0, 19]]) ellipse(x + dx * s, cy + dy * s, r * s, r * s, "#fff");
    }
  }

  function drawCity() {
    for (const b of journey.far) {
      const x = b.x - camX * 0.3;
      if (x > W || x + b.w < 0) continue;
      ctx.fillStyle = b.c; ctx.fillRect(x, 345 - b.h, b.w, b.h);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      for (let wy = 345 - b.h + 12; wy < 330; wy += 22) for (let wx = x + 10; wx < x + b.w - 12; wx += 20) ctx.fillRect(wx, wy, 9, 11);
    }
    for (const b of journey.near) {
      const x = b.x - camX * 0.6;
      if (x > W || x + b.w + 40 < 0) continue;
      ctx.fillStyle = b.c; ctx.fillRect(x, 350 - b.h, b.w, b.h);
      ctx.fillStyle = "#fffbe8";
      for (let wy = 350 - b.h + 14; wy < 300; wy += 30) for (let wx = x + 12; wx < x + b.w - 16; wx += 30) { roundRect(wx, wy, 16, 18, 3); ctx.fill(); }
      ctx.fillStyle = "#7a4b2a"; roundRect(x + b.w / 2 - 10, 318, 20, 32, 4); ctx.fill();              // door
      if (b.awning) for (let i = 0; i < b.w; i += 14) { ctx.fillStyle = (i / 14) % 2 ? "#fff" : "#e8475f"; ctx.fillRect(x + i, 300, 14, 10); }
      if (b.tree) { ctx.fillStyle = "#8a5a2b"; ctx.fillRect(x + b.w + 14, 312, 6, 38); ellipse(x + b.w + 17, 300, 18, 20, "#56b04a"); }
    }
    // park trees once the city ends
    for (let tx = journey.cityEnd * 0.6 + 200; tx < journey.gate * 0.6 + W; tx += 120) {
      const x = tx - camX * 0.6;
      if (x < -40 || x > W + 40) continue;
      ctx.fillStyle = "#8a5a2b"; ctx.fillRect(x - 4, 300, 8, 50); ellipse(x, 285, 30, 32, "#4fae45"); ellipse(x + 14, 275, 18, 18, "#62c25a");
    }
    // a red bus drives past now and then
    const busX = W + 200 - ((time * 160) % (W + 600));
    if (journey.cityEnd - camX > 400) drawBus(busX, 352);
  }

  function drawBus(x, y) {
    ctx.fillStyle = "#e53935"; roundRect(x, y - 62, 150, 56, 10); ctx.fill();
    ctx.fillStyle = "#cfefff"; for (let i = 0; i < 5; i++) { roundRect(x + 10 + i * 27, y - 54, 22, 20, 4); ctx.fill(); }
    ctx.fillStyle = "#fff"; ctx.font = `bold 11px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("ZOO ➜", x + 75, y - 16);
    for (const wx of [x + 30, x + 120]) { ellipse(wx, y - 4, 11, 11, "#333"); ellipse(wx, y - 4, 4, 4, "#ccc"); }
  }

  function drawGround() {
    ctx.fillStyle = "#c9c4bb"; ctx.fillRect(0, 345, W, 22);                     // pavement
    ctx.fillStyle = "#b5afa5"; for (let x = -(camX % 40); x < W; x += 40) ctx.fillRect(x, 345, 2, 22);
    ctx.fillStyle = "#6cc24a"; ctx.fillRect(0, 365, W, H - 365);               // the grass Camel walks on
    ctx.fillStyle = "#58ad39";
    for (let x = -(camX % 12); x < W; x += 12) { ctx.beginPath(); ctx.moveTo(x, 370); ctx.lineTo(x + 4, 360); ctx.lineTo(x + 8, 370); ctx.fill(); }
    ctx.fillStyle = "#ffef7a"; for (let x = -(camX % 90) + 30; x < W; x += 90) { ellipse(x, 420, 4, 4, "#fff6a8"); ellipse(x + 40, 435, 3, 3, "#fff"); }
  }

  function drawSign(s) {
    const x = s.x - camX;
    if (x < -80 || x > W + 80) return;
    ctx.fillStyle = "#8a5a2b"; ctx.fillRect(x - 3, 290, 6, 80);
    ctx.fillStyle = "#2f6b3a"; roundRect(x - 40, 268, 92, 34, 6); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = `bold 20px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("ZOO ➜", x + 6, 292);
  }

  function drawGate() {
    const x = journey.gate - camX;
    if (x > W + 200) return;
    for (const px of [x - 90, x + 90]) {
      ctx.fillStyle = "#ffb703"; ctx.fillRect(px - 14, 190, 28, 180);
      ctx.fillStyle = "#e8475f"; ctx.beginPath(); ctx.moveTo(px - 18, 190); ctx.lineTo(px, 160); ctx.lineTo(px + 18, 190); ctx.fill();
      ctx.strokeStyle = "#555"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, 160); ctx.lineTo(px, 130); ctx.stroke();
      ctx.fillStyle = ["#8ecae6", "#ff7eb6"][px > x ? 1 : 0]; ctx.beginPath(); ctx.moveTo(px, 130); ctx.lineTo(px + 26, 138 + Math.sin(time * 5) * 3); ctx.lineTo(px, 146); ctx.fill();
    }
    ctx.fillStyle = "#e8475f"; roundRect(x - 110, 200, 220, 56, 14); ctx.fill();
    ctx.font = `bold 40px ${FONT}`; ctx.textAlign = "center";
    ["Z", "O", "O"].forEach((l, i) => { ctx.fillStyle = ["#ffe15a", "#8ecae6", "#a0e8af"][i]; ctx.fillText(l, x - 34 + i * 34, 243); });
  }

  // The zoo seen from the street: animals behind fences, trees, and Camel's house inside.
  const ZOO_ANIMALS = [                     // dx: how far from the gate; y: where their feet are
    { kind: "giraffe", dx: -820, y: 345, s: 0.8 },
    { kind: "elephant", dx: -620, y: 345, s: 0.8 },
    { kind: "zebra", dx: -440, y: 345, s: 0.8 },
    { kind: "lion", dx: -260, y: 318, s: 0.75, rock: true },
    { kind: "monkey", dx: 200, y: 214, s: 0.8, tree: true },
    { kind: "elephant", dx: 720, y: 345, s: 0.9, flip: true },
    { kind: "giraffe", dx: 930, y: 345, s: 0.85, flip: true },
  ];
  function drawZooOutside() {
    const g = journey.gate - camX;
    if (g > W + 1000 || g < -1200) return;
    for (const a of ZOO_ANIMALS) {
      const x = g + a.dx;
      if (x < -150 || x > W + 150) continue;
      if (a.rock) { ellipse(x + 10, 334, 46, 20, "#a39b8f"); ellipse(x, 328, 30, 12, "#b8b0a4"); }
      if (a.tree) {
        ctx.fillStyle = "#8a5a2b"; ctx.fillRect(x + 30, 200, 14, 150);
        ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x - 20, 212); ctx.lineTo(x + 80, 212); ctx.stroke();
        for (const [tx, ty, r] of [[x + 10, 190, 34], [x + 40, 170, 40], [x + 72, 192, 32]]) ellipse(tx, ty, r, r * 0.8, "#4fae45");
      }
      drawAnimal({ kind: a.kind, x, y: a.y, s: a.s, flip: a.flip, hop: 0, phase: a.dx });   // phase: so moving past them doesn't speed up their swinging
    }
    // wooden fences on both sides of the gate
    ctx.fillStyle = "#b07b46";
    for (const [from, to] of [[-960, -104], [104, 1100]]) {
      const x0 = Math.max(-10, g + from), x1 = Math.min(W + 10, g + to);
      if (x1 <= x0) continue;
      ctx.fillRect(x0, 296, x1 - x0, 6); ctx.fillRect(x0, 318, x1 - x0, 6);
      for (let px = g + from; px <= g + to; px += 36) if (px > -10 && px < W + 10) { ctx.fillRect(px - 3, 286, 6, 59); ellipse(px, 286, 3, 3, "#b07b46"); }
    }
    drawCamelHouse(journey.house - camX);
  }

  function drawCamelHouse(x) {
    if (x < -200 || x > W + 200) return;
    ctx.fillStyle = "#f4d9a6"; ctx.fillRect(x - 120, 190, 240, 155);                                   // walls
    ctx.fillStyle = "#e9c88c"; for (let by = 205; by < 345; by += 22) ctx.fillRect(x - 120, by, 240, 2);   // planks
    ctx.fillStyle = "#e8475f"; ctx.beginPath(); ctx.moveTo(x - 142, 194); ctx.lineTo(x, 118); ctx.lineTo(x + 142, 194); ctx.fill();   // roof
    ctx.fillStyle = "#c73a50"; ctx.fillRect(x - 142, 190, 284, 8);
    ctx.strokeStyle = "#555"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 118); ctx.lineTo(x, 92); ctx.stroke();   // flag
    ctx.fillStyle = "#ffd23f"; ctx.beginPath(); ctx.moveTo(x, 92); ctx.lineTo(x + 24, 99 + Math.sin(time * 5) * 3); ctx.lineTo(x, 106); ctx.fill();
    ctx.fillStyle = "#8a5a2b"; ctx.beginPath(); ctx.moveTo(x - 40, 345); ctx.lineTo(x - 40, 285); ctx.arc(x, 285, 40, Math.PI, 0); ctx.lineTo(x + 40, 345); ctx.fill();   // big door
    ctx.fillStyle = "#6b4423"; ctx.beginPath(); ctx.moveTo(x - 30, 345); ctx.lineTo(x - 30, 288); ctx.arc(x, 288, 30, Math.PI, 0); ctx.lineTo(x + 30, 345); ctx.fill();
    ellipse(x, 300, 18, 14, "#f2c94c"); ellipse(x, 300, 12, 9, "#ffe9a8");                             // warm light inside
    for (const wx of [x - 88, x + 64]) {                                                                // windows with flower boxes
      ctx.fillStyle = "#cfefff"; roundRect(wx, 232, 26, 28, 4); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillRect(wx + 12, 232, 2, 28); ctx.fillRect(wx, 245, 26, 2);
      ctx.fillStyle = "#8a5a2b"; ctx.fillRect(wx - 3, 260, 32, 7);
      for (let i = 0; i < 4; i++) ellipse(wx + 2 + i * 8, 258, 4, 4, ["#ff7eb6", "#ffd23f", "#c79bff", "#ff7eb6"][i]);
    }
    ctx.fillStyle = "#fff"; roundRect(x - 68, 204, 136, 24, 10); ctx.fill();                          // sign
    ctx.fillStyle = "#3b2a10"; ctx.font = `bold 15px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("🐪 Camel House", x, 221);
  }

  // ----- Characters -----
  const CAMEL_COLOURS = { body: "#dba25c", back: "#b98544", dark: "#c98f4c", snout: "#e8bd82" };
  const FRIEND_COLOURS = { body: "#9c6633", back: "#7f5128", dark: "#6e4522", snout: "#c4915e" };   // the camel friend is darker brown
  function drawCamel(x, y, s, step, flip, blanket, inAir, c = CAMEL_COLOURS) {
    ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
    const leg = (lx, a, colour) => {
      ctx.save(); ctx.translate(lx, -60); ctx.rotate(a);
      ctx.strokeStyle = colour; ctx.lineWidth = 9; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.lineTo(inAir ? 8 : 0, 58); ctx.stroke();
      ellipse(inAir ? 9 : 1, 59, 7, 4, "#6b4a2a"); ctx.restore();
    };
    const swing = k => inAir ? (k % 2 ? -0.5 : 0.5) : Math.sin(step + k * Math.PI) * 0.35;
    leg(-30, swing(1), c.back); leg(22, swing(0), c.back);                      // legs behind
    ctx.strokeStyle = c.dark; ctx.lineWidth = 4;                                     // tail
    ctx.beginPath(); ctx.moveTo(-46, -80); ctx.quadraticCurveTo(-60, -70, -56, -52); ctx.stroke(); ellipse(-56, -50, 4, 7, "#8a5a2b");
    ellipse(0, -76, 50, 27, c.body);                                                  // body
    ellipse(-17, -99, 19, 19, c.body); ellipse(15, -99, 17, 17, c.body);          // humps
    ctx.fillStyle = blanket; roundRect(-20, -88, 44, 26, 5); ctx.fill();                 // circus blanket
    ctx.fillStyle = "#ffd23f"; for (let i = -16; i < 24; i += 8) ellipse(i, -61, 3, 3, "#ffd23f");
    ctx.strokeStyle = c.body; ctx.lineWidth = 20; ctx.lineCap = "round";            // neck
    ctx.beginPath(); ctx.moveTo(36, -84); ctx.quadraticCurveTo(56, -96, 58, -120); ctx.stroke();
    ellipse(68, -126, 21, 13, c.body, -0.1);                                         // head
    ellipse(84, -121, 10, 9, c.snout);                                                // snout
    ellipse(88, -124, 2, 1.5, "#6b4a2a");
    ellipse(52, -138, 6, 4, c.dark, -0.6);                                           // ear
    ellipse(66, -131, 5.5, 6, "#fff"); ellipse(67.5, -130, 3, 3.5, "#2a2116");          // eye
    ctx.strokeStyle = "#2a2116"; ctx.lineWidth = 1.5;
    for (const a of [-2.2, -1.8, -1.4]) { ctx.beginPath(); ctx.moveTo(66 + Math.cos(a) * 6, -131 + Math.sin(a) * 6); ctx.lineTo(66 + Math.cos(a) * 9, -131 + Math.sin(a) * 9); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(80, -117, 5, 0.3, 2.4); ctx.stroke();                        // smile
    ellipse(73, -119, 4, 2.5, "rgba(255,140,150,0.6)");                                   // rosy cheek
    leg(-20, swing(0), c.body); leg(32, swing(1), c.body);                        // legs in front
    ctx.restore();
  }

  function drawFlower(x, colour) {
    ctx.strokeStyle = "#3f9a35"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, GROUND + 2); ctx.lineTo(x, GROUND - 30); ctx.stroke();
    ellipse(x + 8, GROUND - 12, 8, 4, "#4fae45", -0.5);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ellipse(x + Math.cos(a) * 9, GROUND - 34 + Math.sin(a) * 9, 7, 7, colour); }
    ellipse(x, GROUND - 34, 6, 6, "#ffd23f");
  }

  function drawBug(kind, x, y, look) {
    ctx.save(); ctx.translate(x, y);
    const flap = Math.sin(time * 45) * 0.5;
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.strokeStyle = "rgba(120,170,220,0.9)"; ctx.lineWidth = 1;
    for (const [dx, a] of [[-5, -0.5], [5, 0.3]]) { ctx.beginPath(); ctx.ellipse(dx, -13, 9, 6, a + flap, 0, 7); ctx.fill(); ctx.stroke(); }
    if (kind === "bee") {
      ellipse(0, 0, 15, 12, "#ffcf33");
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 15, 12, 0, 0, 7); ctx.clip();
      ctx.fillStyle = "#2a2116"; for (const sx of [-7, 2]) ctx.fillRect(sx, -13, 5, 26); ctx.restore();
    } else {
      ellipse(0, 0, 17, 9, "#ff9f1c");
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 17, 9, 0, 0, 7); ctx.clip();
      ctx.fillStyle = "#2a2116"; for (const sx of [-8, -1, 6]) ctx.fillRect(sx, -10, 4, 20); ctx.restore();
      ctx.fillStyle = "#2a2116"; ctx.beginPath(); ctx.moveTo(16, -2); ctx.lineTo(23, 0); ctx.lineTo(16, 3); ctx.fill();
    }
    ellipse(-9 * look, -3, 4, 4.5, "#fff"); ellipse(-10 * look, -3, 2, 2.5, "#2a2116");    // a friendly eye
    ctx.strokeStyle = "#2a2116"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(-9 * look, 3, 3, 0.2, 2.9); ctx.stroke();
    ctx.restore();
  }

  function drawBugs() {
    for (const b of journey.bugs) {
      const x = b.x - camX;
      if (x < -60 || x > W + 60) continue;
      drawFlower(x, b.flower);
      if (b.fly > 0) {
        if (b.fly < 2.5) drawBug(b.kind, x + b.fly * 70 + Math.sin(b.fly * 12) * 6, GROUND - 52 - b.fly * 140, -1);
      } else {
        drawBug(b.kind, x, GROUND - 50 + Math.sin(time * 4 + b.phase) * 3, 1);
      }
    }
  }

  function drawBubble(text, x, y) {
    ctx.font = `bold 20px ${FONT}`;
    const w = ctx.measureText(text).width + 30;
    ctx.fillStyle = "#fff"; roundRect(x - w / 2, y - 26, w, 40, 18); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 8, y + 13); ctx.lineTo(x, y + 26); ctx.lineTo(x + 10, y + 13); ctx.fill();
    ctx.fillStyle = "#3b2a10"; ctx.textAlign = "center"; ctx.fillText(text, x, y + 1);
  }

  function drawHud() {
    // a star for every bee or wasp jumped over
    ctx.fillStyle = "rgba(255,255,255,0.9)"; roundRect(14, 12, 92, 40, 20); ctx.fill();
    ctx.font = `bold 24px ${FONT}`; ctx.textAlign = "left"; ctx.fillStyle = "#3b2a10"; ctx.fillText(`⭐ ${stars}`, 28, 41);
    // the way to the zoo: Camel's face moves along the line
    const p = Math.min(1, (camX + CAMEL_X) / journey.house), x0 = 250, x1 = 560;
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 10; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x0, 32); ctx.lineTo(x1, 32); ctx.stroke();
    ctx.strokeStyle = "#ffb703"; ctx.beginPath(); ctx.moveTo(x0, 32); ctx.lineTo(x0 + (x1 - x0) * p, 32); ctx.stroke();
    ctx.font = `26px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("🐪", x0 + (x1 - x0) * p, 42);
    drawMiniZoo(x1 + 36, 50);
  }

  // a tiny copy of the zoo gate, with a giraffe peeking over, for the top of the screen
  function drawMiniZoo(x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.font = `20px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("🦒", 14, -28);                  // a giraffe peeking over
    ctx.fillStyle = "#b07b46"; ctx.fillRect(-22, -14, 44, 3); ctx.fillRect(-22, -7, 44, 3);         // fence
    ctx.fillStyle = "#ffb703"; ctx.fillRect(-24, -30, 6, 30); ctx.fillRect(18, -30, 6, 30);          // gate posts
    ctx.fillStyle = "#e8475f"; roundRect(-27, -34, 54, 16, 5); ctx.fill();                           // sign
    ctx.font = `bold 13px ${FONT}`; ctx.textAlign = "center";
    ["Z", "O", "O"].forEach((l, i) => { ctx.fillStyle = ["#ffe15a", "#8ecae6", "#a0e8af"][i]; ctx.fillText(l, -11 + i * 11, -21.5); });
    ctx.restore();
  }

  function drawPops() {
    for (const p of pops) {
      ctx.globalAlpha = 1 - p.t; ctx.font = `bold ${28 + p.t * 10}px ${FONT}`; ctx.textAlign = "center";
      ctx.fillStyle = "#ff6b6b"; ctx.fillText(p.text, p.x + 30, p.y - p.t * 40);
      ctx.fillText("⭐", p.x - 50 + p.t * 30, p.y - p.t * 70);
      ctx.globalAlpha = 1;
    }
  }

  // ----- The zoo -----
  const animals = [
    { kind: "elephant", x: 95, y: 368, s: 1.0, hop: 0, note: 48 },
    { kind: "elephant", x: 185, y: 386, s: 0.62, hop: 0, note: 55 },
    { kind: "monkey", x: 262, y: 118, s: 1, hop: 0, note: 79 },
    { kind: "monkey", x: 338, y: 126, s: 0.85, hop: 0, note: 83 },
    { kind: "lion", x: 272, y: 405, s: 0.8, hop: 0, note: 45 },
    { kind: "camel", x: 565, y: 392, s: 0.8, hop: 0, note: 57 },
    { kind: "zebra", x: 610, y: 330, s: 0.7, hop: 0, note: 62 },
    { kind: "giraffe", x: 735, y: 372, s: 1, hop: 0, note: 67, flip: true },
    { kind: "flamingo", x: 640, y: 405, s: 0.9, hop: 0, note: 74 },
    { kind: "penguin", x: 560, y: 425, s: 0.8, hop: 0, note: 72 },
    { kind: "penguin", x: 590, y: 432, s: 0.7, hop: 0, note: 76 },
  ];

  function updateZoo(dt) {
    zooTime += dt;
    fade = Math.max(0, fade - dt);
    for (const a of animals) a.hop = Math.max(0, a.hop - dt);
    if (Math.random() < dt * 3) confetti.push({ x: Math.random() * W, y: -10, vy: 60 + Math.random() * 60, c: ["#ff6b6b", "#ffd23f", "#4fc3f7", "#a0e8af", "#f4a6d7"][Math.floor(Math.random() * 5)], r: Math.random() * 6 });
    if (Math.random() < dt * 0.8) balloons.push({ x: 40 + Math.random() * (W - 80), y: H + 40, c: ["#ff6b6b", "#ffd23f", "#4fc3f7", "#a0e8af", "#c79bff"][Math.floor(Math.random() * 5)] });
    confetti = confetti.filter(c => (c.y += c.vy * dt) < H + 10);
    balloons = balloons.filter(b => (b.y -= 55 * dt) > -80);
    // the big elephant sprays water now and then
    if (Math.random() < dt * 1.2) spray(animals[0]);
  }

  function spray(a) {
    for (let i = 0; i < 10; i++) drops.push({ x: a.x + 62 * a.s, y: a.y - 96 * a.s, vx: 60 + Math.random() * 90, vy: -220 - Math.random() * 120, t: 0 });
  }

  function tapZoo(px, py) {
    let best = null, bestD = 90;
    for (const a of animals) {
      const ay = a.kind === "monkey" ? a.y + 60 : a.y - 50 * a.s;
      const d = Math.hypot(px - a.x, py - ay);
      if (d < bestD) { best = a; bestD = d; }
    }
    if (Math.hypot(px - 385, py - 300) < bestD) { sfx.pop(64); pops.push({ x: 355, y: 200, t: 0, text: "Hello!" }); return; }
    if (!best) return;
    best.hop = 0.5; sfx.pop(best.note);
    if (best.kind === "elephant") spray(best);
  }

  function drawZooBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#74c6ff"); g.addColorStop(0.6, "#d8f1ff"); g.addColorStop(1, "#fff1c9");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ellipse(720, 60, 30, 30, "#ffe15a");
    ctx.fillStyle = "#9bd770"; ctx.beginPath(); ctx.moveTo(0, 330);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 300 + Math.sin(x * 0.012) * 18);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
    ctx.fillStyle = "#6cc24a"; ctx.fillRect(0, 345, W, H - 345);
    ctx.fillStyle = "#f2d49b"; ctx.beginPath(); ctx.ellipse(410, 420, 170, 34, 0, 0, 7); ctx.fill();      // sandy path
    ctx.fillStyle = "#7fd3f7"; ctx.beginPath(); ctx.ellipse(630, 418, 95, 24, 0, 0, 7); ctx.fill();       // pond
    ctx.strokeStyle = "#b07b46"; ctx.lineWidth = 4;                                                       // fence
    ctx.beginPath(); ctx.moveTo(0, 318); ctx.lineTo(W, 318); ctx.moveTo(0, 332); ctx.lineTo(W, 332); ctx.stroke();
    for (let x = 10; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 310); ctx.lineTo(x, 345); ctx.stroke(); }
    // the monkeys' tree
    ctx.fillStyle = "#8a5a2b"; ctx.fillRect(292, 110, 18, 240);
    ctx.strokeStyle = "#8a5a2b"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(220, 112); ctx.lineTo(390, 112); ctx.stroke();
    for (const [x, y, r] of [[250, 85, 42], [300, 65, 50], [355, 88, 42], [300, 100, 40]]) ellipse(x, y, r, r * 0.8, "#4fae45");
    // bunting and banner
    for (let i = 0; i < 16; i++) {
      const x = 20 + i * 50, y = 150 + Math.sin(i * 0.4) * 6;
      ctx.fillStyle = ["#ff6b6b", "#ffd23f", "#4fc3f7", "#a0e8af"][i % 4];
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40, y); ctx.lineTo(x + 20, y + 24); ctx.fill();
    }
  }

  function drawAnimal(a) {
    const bob = a.hop > 0 ? -Math.sin(a.hop / 0.5 * Math.PI) * 30 : 0;
    const x = a.x, y = a.y + bob, s = a.s, t = time;
    ctx.save(); ctx.translate(x, y); ctx.scale(a.flip ? -s : s, s);              // flip: facing left
    if (a.kind === "elephant") {
      for (const lx of [-34, -14, 12, 30]) { ctx.fillStyle = "#8f99a4"; roundRect(lx - 9, -40, 18, 40, 6); ctx.fill(); }
      ellipse(0, -58, 52, 36, "#9aa3ad");
      ellipse(44, -82, 28, 26, "#9aa3ad");
      ellipse(30, -80, 22, 28, "#b7bfc7", 0.2);                                                // ear
      ctx.strokeStyle = "#9aa3ad"; ctx.lineWidth = 13; ctx.lineCap = "round";                 // trunk
      ctx.beginPath(); ctx.moveTo(64, -78); ctx.quadraticCurveTo(80, -60 + Math.sin(t * 2) * 8, 70 + Math.sin(t * 2) * 6, -40); ctx.stroke();
      ellipse(56, -88, 4, 4.5, "#2a2116"); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(60, -68); ctx.lineTo(72, -60); ctx.lineTo(62, -62); ctx.fill();
      ctx.strokeStyle = "#8f99a4"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-50, -60); ctx.lineTo(-60, -45); ctx.stroke();
    } else if (a.kind === "monkey") {
      ctx.rotate(Math.sin(t * 2 + (a.phase ?? a.x)) * 0.35);                                               // swinging from the branch
      ctx.strokeStyle = "#7a4b2a"; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.stroke();                     // arm
      ellipse(0, 52, 15, 20, "#8b5a33");
      ctx.beginPath(); ctx.moveTo(8, 66); ctx.quadraticCurveTo(30, 80, 22, 56); ctx.stroke();  // tail
      ellipse(0, 26, 15, 14, "#8b5a33"); ellipse(0, 29, 10, 9, "#f2c99b");                     // head
      ellipse(-14, 24, 5, 5, "#f2c99b"); ellipse(14, 24, 5, 5, "#f2c99b");
      ellipse(-4, 26, 2, 2.5, "#2a2116"); ellipse(4, 26, 2, 2.5, "#2a2116");
      ctx.lineWidth = 1.5; ctx.strokeStyle = "#2a2116"; ctx.beginPath(); ctx.arc(0, 31, 4, 0.2, 2.9); ctx.stroke();
    } else if (a.kind === "lion") {
      ctx.strokeStyle = "#e0a85a"; ctx.lineWidth = 5; ctx.lineCap = "round";                // tail with a fluffy tip
      ctx.beginPath(); ctx.moveTo(-30, -40); ctx.quadraticCurveTo(-52, -44 + Math.sin(t * 3) * 4, -48, -68); ctx.stroke();
      ellipse(-48, -70, 6, 8, "#b5651d");
      for (const lx of [-24, 12]) { ctx.fillStyle = "#d99a4e"; roundRect(lx - 6, -26, 12, 26, 5); ctx.fill(); }   // back legs
      ellipse(0, -36, 34, 19, "#f0b968");                                                    // body
      ellipse(2, -28, 22, 8, "#f7d39a");                                                     // tummy
      for (const lx of [-10, 24]) { ctx.fillStyle = "#e9ad5f"; roundRect(lx - 6, -26, 12, 26, 5); ctx.fill(); ellipse(lx + 1, -1, 8, 4, "#f7d39a"); }   // front legs and paws
      for (let i = 0; i < 14; i++) {                                                         // fluffy mane
        const a = i * Math.PI / 7;
        ellipse(34 + Math.cos(a) * 23, -54 + Math.sin(a) * 23, 10, 10, i % 2 ? "#c9661f" : "#d9822b");
      }
      ellipse(34, -54, 24, 24, "#d9822b");
      ellipse(22, -70, 6, 6, "#f0b968"); ellipse(46, -70, 6, 6, "#f0b968");                 // ears
      ellipse(22, -70, 3, 3, "#d99a4e"); ellipse(46, -70, 3, 3, "#d99a4e");
      ellipse(34, -53, 17, 17, "#f0b968");                                                   // face
      ellipse(29, -45, 6.5, 5, "#fbe3b5"); ellipse(39, -45, 6.5, 5, "#fbe3b5");             // muzzle
      ellipse(28.5, -58, 3.5, 4, "#fff"); ellipse(39.5, -58, 3.5, 4, "#fff");               // eyes
      ellipse(29, -57.5, 2, 2.5, "#2a2116"); ellipse(40, -57.5, 2, 2.5, "#2a2116");
      ctx.fillStyle = "#7a3e1d"; ctx.beginPath(); ctx.moveTo(30, -51); ctx.lineTo(38, -51); ctx.lineTo(34, -46); ctx.fill();   // nose
      ctx.strokeStyle = "#7a3e1d"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(34, -46); ctx.lineTo(34, -43);
      ctx.moveTo(30, -42); ctx.quadraticCurveTo(34, -40, 34, -43); ctx.quadraticCurveTo(34, -40, 38, -42); ctx.stroke();      // smile
      ellipse(23, -48, 3.5, 2.2, "rgba(255,140,150,0.6)"); ellipse(45, -48, 3.5, 2.2, "rgba(255,140,150,0.6)");                // rosy cheeks
      for (const [wx, wy] of [[27, -46], [25, -44], [41, -46], [43, -44]]) ellipse(wx, wy, 0.9, 0.9, "#b5651d");               // whisker dots
    } else if (a.kind === "camel") {
      ctx.restore(); drawCamel(x, y, s, 0, true, "#4fc3f7", false, FRIEND_COLOURS); return;
    } else if (a.kind === "zebra") {
      ctx.strokeStyle = "#2a2116"; ctx.lineWidth = 3; ctx.lineCap = "round";                // tail
      ctx.beginPath(); ctx.moveTo(-32, -48); ctx.quadraticCurveTo(-42, -40, -40, -26); ctx.stroke(); ellipse(-40, -24, 3, 6, "#2a2116");
      for (const lx of [-24, -10, 12, 24]) { ctx.fillStyle = "#fff"; ctx.fillRect(lx - 4, -34, 8, 30); ctx.fillStyle = "#2a2116"; ctx.fillRect(lx - 4, -20, 8, 3); ctx.fillRect(lx - 4, -5, 8, 5); }   // legs and hooves
      ctx.save(); ctx.beginPath(); ctx.ellipse(0, -44, 34, 18, 0, 0, 7);                    // body, neck and head share the stripes
      ctx.moveTo(14, -50); ctx.lineTo(34, -98); ctx.lineTo(50, -90); ctx.lineTo(36, -48); ctx.closePath();
      ctx.moveTo(72, -82); ctx.ellipse(56, -88, 18, 10, 0.45, 0, 7); ctx.clip();
      ctx.fillStyle = "#fff"; ctx.fillRect(-40, -110, 120, 90);
      ctx.fillStyle = "#2a2116";
      for (let i = -30; i < 30; i += 10) ctx.fillRect(i, -64, 5, 40);                       // body stripes
      for (let k = -96; k < -50; k += 9) { ctx.beginPath(); ctx.moveTo(10, k + 6); ctx.lineTo(54, k - 6); ctx.lineTo(54, k - 2); ctx.lineTo(10, k + 10); ctx.fill(); }   // neck stripes
      ctx.restore();
      ellipse(68, -80, 8, 7, "#3a3a3a", 0.45);                                               // dark muzzle
      ellipse(70, -80, 1.5, 1.5, "#111");
      ctx.strokeStyle = "#2a2116"; ctx.lineWidth = 6; ctx.lineCap = "round";                // short mane on the back of the neck
      ctx.beginPath(); ctx.moveTo(15, -54); ctx.lineTo(33, -97); ctx.stroke();
      ellipse(40, -102, 4, 8, "#fff", -0.3); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(40, -102, 4, 8, -0.3, 0, 7); ctx.stroke();   // ear
      ellipse(52, -92, 4, 4.5, "#fff"); ellipse(53, -92, 2, 2.5, "#2a2116");                 // eye
    } else if (a.kind === "giraffe") {
      const nod = Math.sin(t * 1.5) * 0.08;
      for (const lx of [-22, -8, 10, 24]) { ctx.fillStyle = "#f5c04a"; ctx.fillRect(lx - 4, -70, 8, 66); ctx.fillStyle = "#7a4b2a"; ctx.fillRect(lx - 4, -5, 8, 5); }
      ellipse(0, -80, 32, 20, "#f5c04a");
      const lean = 0.18 + nod, nx = 20 + Math.sin(lean) * 150, ny = -90 - Math.cos(lean) * 150;   // top of the neck
      ctx.strokeStyle = "#f5c04a"; ctx.lineWidth = 15; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(20, -88); ctx.lineTo(nx, ny); ctx.stroke();
      for (let k = 0.2; k < 0.95; k += 0.18) ellipse(20 + (nx - 20) * k, -88 + (ny + 88) * k, 4, 6, "#c27a2c", lean);
      ctx.strokeStyle = "#a8692c"; ctx.lineWidth = 3;                                          // little horns
      ctx.beginPath(); ctx.moveTo(nx - 2, ny - 6); ctx.lineTo(nx - 4, ny - 18); ctx.moveTo(nx + 6, ny - 6); ctx.lineTo(nx + 6, ny - 18); ctx.stroke();
      ellipse(nx - 4, ny - 19, 3, 3, "#a8692c"); ellipse(nx + 6, ny - 19, 3, 3, "#a8692c");
      ellipse(nx + 10, ny, 20, 11, "#f5c04a");                                                 // head, level and facing forward
      ellipse(nx + 25, ny + 2, 8, 7, "#f7d37a");
      ellipse(nx - 6, ny - 6, 7, 4, "#f5c04a", -0.5);                                          // ear
      ellipse(nx + 6, ny - 3, 4, 4.5, "#fff"); ellipse(nx + 7, ny - 3, 2, 2.5, "#2a2116");     // eye
      for (const [sx, sy] of [[-14, -86], [4, -74], [16, -88], [-4, -90]]) ellipse(sx, sy, 6, 5, "#c27a2c");
    } else if (a.kind === "flamingo") {
      ctx.strokeStyle = "#f48fb1"; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -40); ctx.stroke();                   // standing on one leg
      ctx.beginPath(); ctx.moveTo(-2, -40); ctx.lineTo(8, -26); ctx.lineTo(-2, -22); ctx.stroke();   // the other leg tucked up
      ellipse(0, -48, 20, 12, "#f48fb1");
      ellipse(-3, -50, 12, 7, "#ec6f9c", -0.2);                                              // wing
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(14, -52); ctx.bezierCurveTo(30, -70, 4, -84, 18, -96); ctx.stroke();
      ellipse(20, -98, 7, 6, "#f48fb1");
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(25, -101); ctx.lineTo(32, -97); ctx.lineTo(30, -93); ctx.lineTo(25, -95); ctx.fill();   // beak
      ctx.fillStyle = "#2a2116"; ctx.beginPath(); ctx.moveTo(29.5, -98.5); ctx.lineTo(32, -97); ctx.lineTo(30, -93); ctx.lineTo(28.5, -94); ctx.fill();   // black tip
      ellipse(19, -100, 2.6, 2.6, "#fff"); ellipse(19.5, -100, 1.4, 1.5, "#2a2116");          // eye
    } else if (a.kind === "penguin") {
      ctx.rotate(Math.sin(t * 6 + (a.phase ?? a.x)) * 0.12);                                                // waddle
      ellipse(-14, -24, 4, 11, "#2a2a3a", 0.35); ellipse(14, -24, 4, 11, "#2a2a3a", -0.35);   // flippers
      ellipse(0, -24, 15, 24, "#2a2a3a"); ellipse(0, -20, 10, 18, "#fff");
      ellipse(-5, -40, 4, 4.5, "#fff"); ellipse(5, -40, 4, 4.5, "#fff");
      ellipse(-4.5, -40, 2, 2.5, "#2a2116"); ellipse(5.5, -40, 2, 2.5, "#2a2116");
      ctx.fillStyle = "#ff9f1c"; ctx.beginPath(); ctx.moveTo(-3, -36); ctx.lineTo(3, -36); ctx.lineTo(0, -31); ctx.fill();
      ellipse(-6, 0, 6, 3, "#ff9f1c"); ellipse(6, 0, 6, 3, "#ff9f1c");
    }
    ctx.restore();
  }

  function drawZoo() {
    drawZooBackground();
    for (const b of balloons) {
      ctx.strokeStyle = "rgba(80,80,80,0.6)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b.x, b.y + 26); ctx.quadraticCurveTo(b.x - 6, b.y + 45, b.x, b.y + 60); ctx.stroke();
      ellipse(b.x, b.y, 18, 24, b.c); ellipse(b.x - 6, b.y - 8, 4, 6, "rgba(255,255,255,0.5)");
    }
    animals.filter(a => a.kind === "monkey" || a.kind === "zebra").forEach(drawAnimal);
    animals.filter(a => a.kind === "elephant").forEach(drawAnimal);
    animals.filter(a => a.kind === "giraffe" || a.kind === "lion" || a.kind === "camel").forEach(drawAnimal);
    const hop = Math.abs(Math.sin(zooTime * 3)) * 10;
    drawCamel(385, 400 - hop, 1, 0, false, "#e8475f", false);                                   // our camel, happy to be home
    animals.filter(a => a.kind === "flamingo" || a.kind === "penguin").forEach(drawAnimal);
    for (const d of drops) ellipse(d.x, d.y, 3, 4, "#4fc3f7");
    for (const c of confetti) { ctx.fillStyle = c.c; ctx.fillRect(c.x + Math.sin(c.y * 0.05) * 8, c.y, 6, 9); }
    // banner
    ctx.fillStyle = "#e8475f"; roundRect(W / 2 - 230, 170, 460, 54, 18); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = `bold 30px ${FONT}`; ctx.textAlign = "center";
    ctx.fillText("Welcome home, Camel!", W / 2, 207);
    ctx.fillStyle = "rgba(255,255,255,0.9)"; roundRect(W / 2 - 235, 232, 470, 34, 17); ctx.fill();
    ctx.fillStyle = "#3b2a10"; ctx.font = `bold 18px ${FONT}`;
    ctx.fillText(`⭐ You jumped over ${stars} ${stars === 1 ? "bee" : "bees"}! 🐝   Tap the animals!`, W / 2, 255);
    drawPops();
  }

  // ----- Every frame -----
  function draw() {
    if (state === "zoo") {
      drawZoo();
    } else {
      drawSky(); drawCity(); drawZooOutside(); journey.signs.forEach(drawSign); drawGate(); drawGround(); drawBugs();
      drawCamel(CAMEL_X, GROUND + camel.y, 1, camel.step, false, "#e8475f", !camel.onGround);
      if (state === "walking") {
        const bug = nextBug(), dist = bug ? bug.x - (camX + CAMEL_X) : Infinity;
        if (bubble && time < bubble.until) drawBubble(bubble.text, CAMEL_X + 60, GROUND - 175);
        else if (camel.onGround && dist < IDEAL + HELP && dist > -10) drawBubble("Jump!", CAMEL_X + 50, GROUND - 175 - Math.abs(Math.sin(time * 6)) * 10);
        drawHud(); drawPops();
      }
    }
    if (fade > 0) { ctx.fillStyle = `rgba(255,250,230,${Math.min(1, fade / 0.8)})`; ctx.fillRect(0, 0, W, H); }
  }

  let last = performance.now();
  function frame(t) {
    const dt = Math.min(0.033, (t - last) / 1000); last = t;
    update(dt); draw(); requestAnimationFrame(frame);
  }

  // ----- Controls: any key or tap makes Camel jump -----
  window.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key === "Escape" || e.key === "Tab") return;
    if (e.target.closest && e.target.closest("button, input, a")) return;
    if (state === "zoo") return;
    e.preventDefault(); press();
  });
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (state === "zoo") {
      const r = canvas.getBoundingClientRect();
      tapZoo((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H);
    } else press();
  });
  overlay.addEventListener("pointerdown", e => { if (!e.target.closest("button")) { e.preventDefault(); press(); } });
  document.getElementById("play").onclick = () => press();
  againBtn.onclick = () => { againBtn.hidden = true; start(); };
  fullBtn.onclick = () => {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (box.requestFullscreen || box.webkitRequestFullscreen).call(box);
    fullBtn.blur();
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopMusic(); else if (state !== "title") startMusic(); });

  window.camelTest = { start, skipTo: x => { camX = x; }, zoo: () => { start(); state = "zoo"; fade = 0; againBtn.hidden = false; } };   // shortcuts for testing
  requestAnimationFrame(frame);
}
