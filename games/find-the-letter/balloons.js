// Find the letter: balloons with lower case letters float up into the sky.
// A voice says a letter ("B. Buh, as in ball."), and the child pops the balloon with that letter.
// Right balloon: a pop, a happy chime, a word of praise and a shower of confetti.
// Wrong balloon: it wobbles and the voice says the letter again. 20 letters make one game.
(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const box = document.getElementById("box");
  const overlay = document.getElementById("overlay");
  const endScreen = document.getElementById("end");
  const foundText = document.getElementById("found");
  const againButton = document.getElementById("again");

  // ---- Settings you can play with ----
  const LETTERS_PER_GAME = 20;  // how many letters to find before the end screen
  const MAX_BALLOONS = 3;       // how many balloons float at once
  const RISE_SECONDS = 10;      // how long a balloon takes to float from the bottom to the top
  const SPAWN_GAP = 2.2;        // seconds between new balloons
  const REMIND_SECONDS = 14;    // say the letter again if nobody has found it for this long
  const VOICE_RATE = 0.85;      // how fast the voice speaks (1 = normal)

  // ---- The letters ----
  // name: what the voice says for the letter (a capital on its own reads as the letter's name;
  //       "Zed" is written out so every voice says zed, not zee).
  // sound: how the letter sounds, spelled so a reading voice can say it. Use "" for none.
  // word and picture: shown after the balloon pops.
  const LETTERS = {
    a: { name: "A",   sound: "ah",   word: "apple",    picture: "🍎" },
    b: { name: "B",   sound: "buh",  word: "ball",     picture: "⚽" },
    c: { name: "C",   sound: "kuh",  word: "cat",      picture: "🐱" },
    d: { name: "D",   sound: "duh",  word: "dog",      picture: "🐶" },
    e: { name: "E",   sound: "eh",   word: "egg",      picture: "🥚" },
    f: { name: "F",   sound: "fuh",  word: "fish",     picture: "🐟" },
    g: { name: "G",   sound: "guh",  word: "goat",     picture: "🐐" },
    h: { name: "H",   sound: "huh",  word: "hat",      picture: "👒" },
    i: { name: "I",   sound: "ih",   word: "insect",   picture: "🐛" },
    j: { name: "J",   sound: "juh",  word: "juice",    picture: "🧃" },
    k: { name: "K",   sound: "kuh",  word: "kite",     picture: "🪁" },
    l: { name: "L",   sound: "luh",  word: "lion",     picture: "🦁" },
    m: { name: "M",   sound: "mmm",  word: "moon",     picture: "🌙" },
    n: { name: "N",   sound: "nuh",  word: "nest",     picture: "🪺" },
    o: { name: "O",   sound: "aw",   word: "octopus",  picture: "🐙" },
    p: { name: "P",   sound: "puh",  word: "pig",      picture: "🐷" },
    q: { name: "Q",   sound: "kwuh", word: "queen",    picture: "👸" },
    r: { name: "R",   sound: "ruh",  word: "rabbit",   picture: "🐰" },
    s: { name: "S",   sound: "sss",  word: "sun",      picture: "☀️" },
    t: { name: "T",   sound: "tuh",  word: "tiger",    picture: "🐯" },
    u: { name: "U",   sound: "uh",   word: "umbrella", picture: "☂️" },
    v: { name: "V",   sound: "vuh",  word: "van",      picture: "🚐" },
    w: { name: "W",   sound: "wuh",  word: "web",      picture: "🕸️" },
    x: { name: "X",   sound: "",     word: "fox",      picture: "🦊" },
    y: { name: "Y",   sound: "yuh",  word: "yellow",   picture: "💛" },
    z: { name: "Zed", sound: "zuh",  word: "zebra",    picture: "🦓" },
  };
  const ALPHABET = Object.keys(LETTERS);
  const PRAISE = ["Well done!", "Yes, that's it!", "Great job!", "You found it!", "Brilliant!", "Hooray!"];

  // Balloon colours: bright but light, so the dark letters are easy to read.
  const COLOURS = ["#ff8fb1", "#ffd84d", "#8fe08a", "#ffb066", "#c9a3ff", "#6fe0c8", "#ff7b7b"];
  const LETTER_COLOUR = "#24304a";
  const FONT = '"School Letters", "Andika", "Comic Sans MS", system-ui, sans-serif';

  let width = 0, height = 0, ratio = 1;

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    makeClouds();
  }
  const balloonSize = () => Math.max(38, Math.min(80, Math.min(width, height) * 0.14));

  // ======================= The voice =======================
  // Uses the device's own reading voice. We look for an Australian voice first, then other
  // voices that say "zed" (British, New Zealand), then any English voice.
  let voice = null;
  function pickVoice() {
    const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    const english = voices.filter(v => /^en/i.test(v.lang));
    const find = lang => english.find(v => v.lang.replace("_", "-").toLowerCase() === lang);
    voice = find("en-au") || find("en-gb") || find("en-nz") || english[0] || null;
  }
  if (window.speechSynthesis) {
    pickVoice();
    speechSynthesis.addEventListener?.("voiceschanged", pickVoice);
  }
  let speakingUntil = 0;        // when the voice will have finished what it's saying
  function say(text) {
    if (!window.speechSynthesis) return;
    stopClip();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = "en-AU";
    u.rate = VOICE_RATE; u.pitch = 1.1;
    speechSynthesis.speak(u);
    speakingUntil = performance.now() / 1000 + 2;
  }

  // ---- Recorded voice ----
  // The real voice: one recording per letter in the voice folder (a.m4a says "A, a, as in
  // apple"), plus praise1 to praise6 and end. The reading voice above is only a stand-in in
  // case the recordings can't load.
  const CLIP_NAMES = [...ALPHABET, "praise1", "praise2", "praise3", "praise4", "praise5", "praise6", "end"];
  const clips = {};
  const downloads = Promise.all(CLIP_NAMES.map(name =>
    fetch(`voice/${name}.m4a`).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null)));
  let clipsReady = null;
  function loadClips() {        // turn the downloads into sound, once there's an audio context
    if (!clipsReady) {
      const a = audio();
      clipsReady = downloads.then(files => Promise.all(files.map((file, i) =>
        file && a ? a.decodeAudioData(file).then(buf => { clips[CLIP_NAMES[i]] = buf; }).catch(() => {}) : null)));
    }
    return clipsReady;
  }
  let playing = null;
  function stopClip() { if (playing) { try { playing.stop(); } catch (e) { /* already stopped */ } playing = null; } }
  function playClip(name) {     // false if that recording isn't available
    const buf = clips[name];
    if (!buf || !ac) return false;
    stopClip();
    if (window.speechSynthesis) speechSynthesis.cancel();
    const src = ac.createBufferSource();
    src.buffer = buf; src.connect(ac.destination); src.start();
    playing = src;
    speakingUntil = performance.now() / 1000 + buf.duration;
    return true;
  }

  function prompt(letter) {
    if (playClip(letter)) return;
    const l = LETTERS[letter];
    say(l.sound ? `${l.name}. ${l.sound}, as in ${l.word}.` : `${l.name}, as in ${l.word}.`);
  }
  function sayPraise() {
    const k = Math.floor(Math.random() * PRAISE.length);
    if (!playClip(`praise${k + 1}`)) say(PRAISE[k]);
  }

  // ======================= Sound effects =======================
  // Made live with Web Audio: no recordings.
  let ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  function tone(freq, start, length, type = "triangle", volume = 0.18) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + start;
    const osc = a.createOscillator(), gain = a.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(a.destination);
    osc.start(t); osc.stop(t + length + 0.05);
  }
  function popSound() {
    const a = audio(); if (!a) return;
    const length = 0.12, buffer = a.createBuffer(1, Math.round(a.sampleRate * length), a.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    const src = a.createBufferSource(), filter = a.createBiquadFilter(), gain = a.createGain();
    src.buffer = buffer; filter.type = "bandpass"; filter.frequency.value = 1400; gain.gain.value = 0.9;
    src.connect(filter).connect(gain).connect(a.destination);
    src.start();
  }
  function cheerSound() {   // a happy rising chime: C E G C E
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.08 + i * 0.09, 0.5, "triangle", 0.16));
    tone(2093, 0.55, 0.7, "sine", 0.06);
  }
  function wobbleSound() {  // a soft, low "boop": no buzzer
    const a = audio(); if (!a) return;
    const t = a.currentTime;
    const osc = a.createOscillator(), gain = a.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(330, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.25);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(gain).connect(a.destination);
    osc.start(t); osc.stop(t + 0.35);
  }
  function hoorayTune() {   // a little fanfare for the end screen
    [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [784, 0.65], [1047, 0.8]]
      .forEach(([f, s]) => tone(f, s, 0.45, "triangle", 0.16));
  }

  // ======================= The game =======================
  let started = false, finished = false;
  let bag = [];                 // the letters still to find in this game, in order
  let found = [];               // the letters found so far
  let target = null;            // the letter to find now (null between letters)
  let targetSince = 0;          // when the voice last asked for it
  let spawnClock = 0;           // seconds until the next balloon
  let sinceTarget = 0;          // balloons let go since the last one with the target letter
  let praise = null;            // the picture and word shown after a pop
  const balloons = [], confetti = [], bits = [];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function startGame() {
    started = true; finished = false;
    bag = shuffle(ALPHABET.slice()).slice(0, LETTERS_PER_GAME);
    found = []; target = null; balloons.length = 0; confetti.length = 0; bits.length = 0; praise = null;
    overlay.hidden = true; endScreen.hidden = true; againButton.hidden = false;
    audio();                  // made during the button tap, so phones allow sound
    const wait = new Promise(r => setTimeout(r, 4000));   // don't wait forever on a slow connection
    Promise.race([loadClips(), wait]).then(() => { if (started && !finished && !target) nextLetter(); });
    keepScreenOn();
  }

  function nextLetter() {
    target = bag[found.length];
    targetSince = performance.now() / 1000;
    sinceTarget = 9;          // so the next balloon to come up has this letter
    if (!balloons.some(b => b.letter === target && !b.gone)) spawnClock = Math.min(spawnClock, 0.6);
    prompt(target);
  }

  // Which letter the next balloon gets: the target if it isn't in the sky (at least every
  // second balloon), otherwise a different letter that isn't already floating.
  function chooseLetter() {
    const inSky = new Set(balloons.filter(b => !b.gone).map(b => b.letter));
    if (target && !inSky.has(target) && (sinceTarget >= 1 || Math.random() < 0.5)) {
      sinceTarget = 0;
      return target;
    }
    sinceTarget++;
    const others = ALPHABET.filter(l => l !== target && !inSky.has(l));
    return others[Math.floor(Math.random() * others.length)];
  }

  function letGo() {
    const r = balloonSize();
    // Split the sky into lanes and use the lane whose last balloon has floated furthest away.
    const lanes = Math.max(MAX_BALLOONS, Math.floor(width / (r * 2.4)));
    const laneWidth = width / lanes;
    let best = 0, bestGap = -1;
    for (let i = 0; i < lanes; i++) {
      const lowest = balloons.filter(b => !b.gone && b.lane === i).reduce((m, b) => Math.max(m, b.y), -Infinity);
      const gap = lowest === -Infinity ? 1e9 : height - lowest;
      const score = gap + Math.random() * r;           // a little randomness among equally free lanes
      if (score > bestGap) { bestGap = score; best = i; }
    }
    const colour = COLOURS[Math.floor(Math.random() * COLOURS.length)];
    balloons.push({
      letter: chooseLetter(), colour, r, lane: best,
      x: (best + 0.5) * laneWidth, y: height + r * 1.3,
      speed: (height + r * 3) / (RISE_SECONDS * (0.9 + Math.random() * 0.2)),
      swayPhase: Math.random() * Math.PI * 2, swayAmount: r * (0.15 + Math.random() * 0.15),
      wobble: 0, gone: false,
    });
  }

  function tap(px, py) {
    if (!started || finished) return;
    // the balloon drawn last is on top, so check from the end
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      if (b.gone) continue;
      const dx = (px - drawX(b)) / (b.r * 0.9 + 10), dy = (py - b.y) / (b.r + 10);
      if (dx * dx + dy * dy > 1) continue;
      if (target && b.letter === target) pop(b);
      else if (target) {
        b.wobble = 1;
        wobbleSound();
        if (performance.now() / 1000 > speakingUntil) { prompt(target); targetSince = performance.now() / 1000; }
      }
      return;
    }
  }

  function pop(b) {
    b.gone = true;
    popSound();
    cheerSound();
    sayPraise();
    for (let i = 0; i < 18; i++) {                     // bits of balloon flying out
      const a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 220;
      bits.push({ x: drawX(b), y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, colour: b.colour });
    }
    showerConfetti(110);
    const letter = target;
    found.push(letter);
    praise = { letter, time: 0 };
    target = null;
    if (found.length >= LETTERS_PER_GAME) setTimeout(finish, 2600);
    else setTimeout(() => { if (started && !finished) nextLetter(); }, 2800);
  }

  function finish() {
    finished = true; target = null; againButton.hidden = true;
    foundText.textContent = found.join(" ");
    endScreen.hidden = false;
    showerConfetti(260);
    hoorayTune();
    if (!playClip("end")) say("Hooray! You found twenty letters!");
  }

  function showerConfetti(count) {
    const colours = ["#e8475f", "#ffd84d", "#4cc3ff", "#8fe08a", "#ff9f1c", "#c9a3ff", "#ffffff"];
    for (let i = 0; i < count; i++) {
      confetti.push({
        x: Math.random() * width, y: -20 - Math.random() * height * 0.6,
        vy: 70 + Math.random() * 90, swing: 20 + Math.random() * 40, phase: Math.random() * 6.3,
        spin: (Math.random() - 0.5) * 10, turn: Math.random() * 6.3,
        w: 6 + Math.random() * 6, h: 3 + Math.random() * 5,
        colour: colours[Math.floor(Math.random() * colours.length)],
      });
    }
  }

  // ======================= Drawing =======================
  let clouds = [];
  function makeClouds() {
    clouds = [];
    const n = Math.max(3, Math.round(width / 220));
    for (let i = 0; i < n; i++) {
      clouds.push({ x: Math.random() * width, y: height * (0.08 + Math.random() * 0.55),
                    size: 30 + Math.random() * 30, speed: 4 + Math.random() * 6 });
    }
  }
  function drawSky(dt) {
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, "#5fb8ec"); g.addColorStop(1, "#c6ecff");
    ctx.fillStyle = g; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x - c.size * 2.5 > width) c.x = -c.size * 2.5;
      const s = c.size;
      ctx.beginPath();
      ctx.arc(c.x, c.y, s, 0, Math.PI * 2);
      ctx.arc(c.x + s * 0.9, c.y + s * 0.2, s * 0.75, 0, Math.PI * 2);
      ctx.arc(c.x - s * 0.9, c.y + s * 0.25, s * 0.65, 0, Math.PI * 2);
      ctx.arc(c.x + s * 0.3, c.y - s * 0.45, s * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const drawX = b => b.x + Math.sin(b.swayPhase) * b.swayAmount;

  function drawBalloon(b) {
    const x = drawX(b), y = b.y, r = b.r;
    const tilt = Math.sin(b.swayPhase) * 0.06 + Math.sin(b.wobble * 18) * 0.25 * b.wobble;
    // the string, swaying behind
    ctx.strokeStyle = "rgba(60, 60, 80, 0.55)"; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + r * 1.08);
    ctx.bezierCurveTo(x + r * 0.25, y + r * 1.5, x - r * 0.25, y + r * 1.9, x + Math.sin(b.swayPhase + 1) * r * 0.2, y + r * 2.4);
    ctx.stroke();

    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt);
    // the knot
    ctx.fillStyle = shade(b.colour, -0.2);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.95); ctx.lineTo(-r * 0.12, r * 1.12); ctx.lineTo(r * 0.12, r * 1.12); ctx.closePath();
    ctx.fill();
    // the balloon, a little taller than wide, with a shine
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
    g.addColorStop(0, shade(b.colour, 0.35)); g.addColorStop(0.6, b.colour); g.addColorStop(1, shade(b.colour, -0.18));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.88, r, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath(); ctx.ellipse(-r * 0.4, -r * 0.5, r * 0.13, r * 0.24, -0.5, 0, Math.PI * 2); ctx.fill();
    // the letter
    ctx.fillStyle = LETTER_COLOUR;
    ctx.font = `bold ${Math.round(r * 1.15)}px ${FONT}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(b.letter, 0, r * 0.02);
    ctx.restore();
  }

  function shade(hex, amount) {   // lighter (amount > 0) or darker (amount < 0)
    const n = parseInt(hex.slice(1), 16);
    const mix = c => Math.round(amount > 0 ? c + (255 - c) * amount : c * (1 + amount));
    return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
  }

  function drawPraise(dt) {
    if (!praise) return;
    praise.time += dt;
    const t = praise.time, life = 2.6;
    if (t > life) { praise = null; return; }
    const fade = Math.min(1, t / 0.25, (life - t) / 0.4);
    const grow = 0.7 + 0.3 * Math.min(1, t / 0.3);
    const l = LETTERS[praise.letter];
    const size = Math.min(width, height) * 0.2 * grow;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 253, 246, 0.85)";
    const cx = width / 2, cy = height * 0.42;
    roundRect(cx - size * 1.5, cy - size * 0.95, size * 3, size * 2.2, size * 0.3);
    ctx.font = `${Math.round(size * 0.95)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(l.picture, cx, cy - size * 0.2);
    // the word, with its first letter in red
    ctx.font = `bold ${Math.round(size * 0.42)}px ${FONT}`;
    const word = l.word, first = word.indexOf(praise.letter) >= 0 ? word.indexOf(praise.letter) : 0;
    const whole = ctx.measureText(word).width;
    let x = cx - whole / 2;
    ctx.textAlign = "left";
    for (let i = 0; i < word.length; i++) {
      ctx.fillStyle = i === first ? "#e8475f" : LETTER_COLOUR;
      ctx.fillText(word[i], x, cy + size * 0.75);
      x += ctx.measureText(word[i]).width;
    }
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill();
  }

  function drawProgress() {   // a row of dots, one per letter, filled in as letters are found
    if (!started) return;
    const gap = Math.min(18, (width - 90) / LETTERS_PER_GAME), dot = gap * 0.36;
    for (let i = 0; i < LETTERS_PER_GAME; i++) {
      const x = 14 + dot + i * gap, y = 18;
      ctx.beginPath(); ctx.arc(x, y, dot, 0, Math.PI * 2);
      ctx.fillStyle = i < found.length ? "#ffcc00" : "rgba(255, 255, 255, 0.6)";
      ctx.fill();
      ctx.strokeStyle = i < found.length ? "#d99a00" : "rgba(80, 120, 160, 0.5)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }

  function drawConfetti(dt, time) {
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.y += c.vy * dt; c.turn += c.spin * dt;
      if (c.y > height + 20) { confetti.splice(i, 1); continue; }
      ctx.save();
      ctx.translate(c.x + Math.sin(time * 2 + c.phase) * c.swing, c.y);
      ctx.rotate(c.turn);
      ctx.scale(1, Math.cos(c.turn * 1.3));           // pieces flip over as they fall
      ctx.fillStyle = c.colour;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const p = bits[i];
      p.life -= dt;
      if (p.life <= 0) { bits.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt;
      ctx.globalAlpha = Math.min(1, p.life / 0.3);
      ctx.fillStyle = p.colour;
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // ======================= Every frame =======================
  let last = performance.now() / 1000;
  function frame() {
    const time = performance.now() / 1000;
    const dt = Math.min(0.05, time - last);
    last = time;

    if (started && !finished) {
      spawnClock -= dt;
      if (spawnClock <= 0 && balloons.filter(b => !b.gone).length < MAX_BALLOONS) {
        letGo();
        spawnClock = SPAWN_GAP * (0.8 + Math.random() * 0.4);
      }
      if (target && time - targetSince > REMIND_SECONDS) { prompt(target); targetSince = time; }
    }
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.y -= b.speed * dt;
      b.swayPhase += dt * 1.3;
      b.wobble = Math.max(0, b.wobble - dt * 1.6);
      if (b.gone || b.y < -b.r * 1.2) balloons.splice(i, 1);  // popped, or vanished into the sky
    }

    drawSky(dt);
    for (const b of balloons) drawBalloon(b);
    drawPraise(dt);
    drawConfetti(dt, time);
    drawProgress();
    requestAnimationFrame(frame);
  }

  // ======================= Buttons and touches =======================
  canvas.addEventListener("pointerdown", e => {
    const rect = canvas.getBoundingClientRect();
    tap(e.clientX - rect.left, e.clientY - rect.top);
  });
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  document.getElementById("play").addEventListener("click", startGame);
  document.getElementById("replay").addEventListener("click", startGame);
  againButton.addEventListener("click", () => {
    if (target) { prompt(target); targetSince = performance.now() / 1000; }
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
  const fsChange = () => setTimeout(() => { resize(); balloons.length = 0; spawnClock = 0.3; }, 50);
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
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { if (window.speechSynthesis) speechSynthesis.cancel(); if (ac) ac.suspend(); }
    else { if (ac) ac.resume(); keepScreenOn(); }
  });

  window.addEventListener("resize", resize);
  resize();
  if (document.fonts) document.fonts.load(`bold 40px "School Letters"`);
  requestAnimationFrame(frame);

  // A hidden test hook: balloonTest.start(), .info(), .tapRight(), .tapWrong(), .finish()
  window.balloonTest = {
    start: startGame,
    info: () => ({ target, found: found.slice(), balloons: balloons.map(b => [b.letter, Math.round(drawX(b)), Math.round(b.y)]),
                   voice: voice && `${voice.name} (${voice.lang})`, finished }),
    tapRight: () => { const b = balloons.find(b => b.letter === target && !b.gone); if (b) tap(drawX(b), b.y); return !!b; },
    tapWrong: () => { const b = balloons.find(b => b.letter !== target && !b.gone); if (b) tap(drawX(b), b.y); return !!b; },
    finish: () => { found = bag.slice(0, LETTERS_PER_GAME - 1); target = bag[LETTERS_PER_GAME - 1]; },
  };
})();
