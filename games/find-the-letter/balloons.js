// Find the letter: balloons with lower case letters float up into the sky.
// A voice says a letter ("B, b, as in ball."), and the child pops the balloon with that letter.
// Right balloon: a pop, a happy chime, a word of praise and a shower of confetti.
// Wrong balloon: it wobbles and the voice says the letter again.
// Four levels: 1 gentle, 2 against the clock, 3 picture puzzles, 4 a balloon storm with lives.
(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const box = document.getElementById("box");
  const hud = document.getElementById("hud");
  const overlay = document.getElementById("overlay");
  const endScreen = document.getElementById("end");
  const againButton = document.getElementById("again");
  const levelMenu = document.getElementById("level");
  const levelAbout = document.getElementById("level-about");
  const playButton = document.getElementById("play");
  const replayButton = document.getElementById("replay");

  // ---- The levels: settings you can play with ----
  // balloons: how many float at once. rise: seconds to float from the bottom to the top.
  // gap: seconds between new balloons. size: balloon size, as a share of the screen.
  // letters: how many to find (Infinity = until the lives run out). lives: 0 = no lives.
  // mode: "listen" (the voice says the letter) or "picture" (a picture, no voice).
  // speedUp: how much faster each letter makes the balloons. fastest: their top speed (0 = none).
  // endless: new balloons also come quicker as they speed up, so the sky stays full.
  // nextAfter: seconds from a pop to the next letter. pickLow: the letter to find is always on a
  //   balloon in the bottom half of the sky, so there's plenty of time to spot it.
  const LEVELS = {
    1: { name: "Gentle breeze", about: "Ages 3 and up: 3 slow balloons, no rush.",
         balloons: 3, rise: 10, gap: 2.2, size: 0.14, letters: 20, mode: "listen",
         lookAlikesApart: true, pickLow: true, nextAfter: 2.8 },
    2: { name: "Race the clock", about: "Ages 4 and up: more balloons, and a timer to beat your best time.",
         balloons: 4, rise: 8, gap: 1.7, size: 0.13, letters: 20, mode: "listen", timer: true, nextAfter: 1.8 },
    3: { name: "Picture puzzle", about: "Ages 5 and up: pop the letter the picture starts with.",
         balloons: 4, rise: 9, gap: 1.9, size: 0.13, letters: 20, mode: "picture", timer: true, nextAfter: 3.4 },
    4: { name: "Balloon storm", about: "Ages 6 and up: fast balloons, 3 lives, and a high score.",
         balloons: 6, rise: 6.5, gap: 0.9, size: 0.115, letters: Infinity, mode: "listen", lives: 3,
         score: true, golden: true, speedUp: 0.035, fastest: 3.6, nextAfter: 0.9 },
    5: { name: "Endless storm", about: "For big kids and grown-ups: like the storm, but it never stops speeding up.",
         balloons: 6, rise: 6.5, gap: 0.9, size: 0.115, letters: Infinity, mode: "listen", lives: 3,
         score: true, golden: true, speedUp: 0.04, fastest: 0, endless: true, nextAfter: 0.9 },
  };
  const REMIND_SECONDS = 14;    // say the letter again if nobody has found it for this long
  const VOICE_RATE = 0.85;      // how fast the stand-in reading voice speaks (1 = normal)
  const MAX_LIVES = 5;
  const LOOK_ALIKES = "bdpq";

  // ---- The letters ----
  // name, sound: what the stand-in reading voice says, if the recordings can't load
  //   (a capital on its own reads as the letter's name; "Zed" is written out).
  // word and picture: shown after the balloon pops. also: in level 3, letters for other names of
  //   the picture that count as right too (🐰 bunny, 🐶 puppy, 🐱 kitty, 🕸️ spider web, ⚽ football
  //   or soccer ball, 🚐 bus). picturePuzzle: false leaves the letter
  //   out of level 3, because its picture could be named another way.
  const LETTERS = {
    a: { name: "A",   sound: "ah",   word: "apple",    picture: "🍎" },
    b: { name: "B",   sound: "buh",  word: "ball",     picture: "⚽", also: "fs" },
    c: { name: "C",   sound: "kuh",  word: "cat",      picture: "🐱", also: "k" },
    d: { name: "D",   sound: "duh",  word: "dog",      picture: "🐶", also: "p" },
    e: { name: "E",   sound: "eh",   word: "egg",      picture: "🥚" },
    f: { name: "F",   sound: "fuh",  word: "fish",     picture: "🐟" },
    g: { name: "G",   sound: "guh",  word: "goat",     picture: "🐐" },
    h: { name: "H",   sound: "huh",  word: "hat",      picture: "👒" },
    i: { name: "I",   sound: "ih",   word: "insect",   picture: "🦗", picturePuzzle: false },
    j: { name: "J",   sound: "juh",  word: "juice",    picture: "🧃" },
    k: { name: "K",   sound: "kuh",  word: "kite",     picture: "🪁" },
    l: { name: "L",   sound: "luh",  word: "lion",     picture: "🦁" },
    m: { name: "M",   sound: "mmm",  word: "moon",     picture: "🌙" },
    n: { name: "N",   sound: "nuh",  word: "nest",     picture: "🪺" },
    o: { name: "O",   sound: "aw",   word: "octopus",  picture: "🐙" },
    p: { name: "P",   sound: "puh",  word: "pig",      picture: "🐷" },
    q: { name: "Q",   sound: "kwuh", word: "queen",    picture: "👑", picturePuzzle: false },
    r: { name: "R",   sound: "ruh",  word: "rabbit",   picture: "🐰", also: "b" },
    s: { name: "S",   sound: "sss",  word: "sun",      picture: "☀️" },
    t: { name: "T",   sound: "tuh",  word: "tiger",    picture: "🐯" },
    u: { name: "U",   sound: "uh",   word: "umbrella", picture: "☂️" },
    v: { name: "V",   sound: "vuh",  word: "van",      picture: "🚐", also: "b" },
    w: { name: "W",   sound: "wuh",  word: "web",      picture: "🕸️", also: "s" },
    x: { name: "X",   sound: "",     word: "fox",      picture: "🦊", picturePuzzle: false },
    y: { name: "Y",   sound: "yuh",  word: "yellow",   picture: "💛", picturePuzzle: false },
    z: { name: "Zed", sound: "zuh",  word: "zebra",    picture: "🦓" },
  };
  const ALPHABET = Object.keys(LETTERS);
  const PRAISE = ["Well done!", "Yes, that's it!", "Great job!", "You found it!", "Brilliant!", "Hooray!"];

  // Balloon colours: bright but light, so the dark letters are easy to read.
  const COLOURS = ["#ff8fb1", "#ffd84d", "#8fe08a", "#ffb066", "#c9a3ff", "#6fe0c8", "#ff7b7b"];
  const LETTER_COLOUR = "#24304a";
  const FONT = '"School Letters", "Comic Sans MS", system-ui, sans-serif';
  const EMOJI_FONT = 'system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let width = 0, height = 0, ratio = 1;
  let level = 1;
  try { level = Number(localStorage.getItem("findTheLetter.level")) || 1; } catch (e) { /* private mode */ }
  if (!LEVELS[level]) level = 1;
  let L = LEVELS[level];

  // ======================= Screen size =======================
  // When the screen changes size (turning the phone, full screen), everything in the sky
  // is stretched to the new size, so no balloon ends up off the edge.
  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const oldW = width, oldH = height;
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (oldW && oldH) {
      const r = balloonSize();
      for (const b of balloons) {
        b.x *= width / oldW; b.y *= height / oldH; b.speed *= height / oldH;
        b.swayAmount *= r / b.r; b.r = r;
      }
    }
    makeClouds();
  }
  const balloonSize = () => Math.max(34, Math.min(80, Math.min(width, height) * L.size));

  // ======================= The voice =======================
  // The real voice is a recording per letter in the voice folder (a.m4a says "A, a, as in
  // apple"), plus praise1 to praise6 and end. The device's own reading voice is only a
  // stand-in, in case the recordings can't load: Australian if there is one, then British
  // or New Zealand (they say "zed"), then any English voice.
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

  const CLIP_NAMES = [...ALPHABET, "praise1", "praise2", "praise3", "praise4", "praise5", "praise6", "end"];
  const clips = {};
  let downloads = null, clipsReady = null;
  function startDownloads() {   // only once someone shows interest, to save phone data
    if (!downloads) downloads = Promise.all(CLIP_NAMES.map(name =>
      fetch(`voice/${name}.m4a`).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null)));
    return downloads;
  }
  function loadClips() {        // turn the downloads into sound, once there's an audio context
    if (!clipsReady) {
      const a = audio();
      clipsReady = startDownloads().then(files => Promise.all(files.map((file, i) =>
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
  function sayLetter(letter) {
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
    if (ac.state !== "running") ac.resume().catch(() => {});   // iPhones can leave it "interrupted"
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
  function quickChime(step) {   // level 4: a short chime that climbs higher with each pop in a streak
    const base = 523 * Math.pow(2, Math.min(step, 12) / 12);
    tone(base, 0.03, 0.25, "triangle", 0.15); tone(base * 1.5, 0.1, 0.3, "triangle", 0.12);
  }
  function sparkleSound() { [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.05, 0.35, "sine", 0.1)); }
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
  function lifeLostSound() { tone(392, 0, 0.25, "sine", 0.14); tone(294, 0.2, 0.4, "sine", 0.14); }
  function hoorayTune() {   // a little fanfare for the end screen
    [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45], [784, 0.65], [1047, 0.8]]
      .forEach(([f, s]) => tone(f, s, 0.45, "triangle", 0.16));
  }

  // ======================= Best times and scores =======================
  // Kept on this device only (in the browser's local storage).
  let bests = {};
  try { bests = JSON.parse(localStorage.getItem("findTheLetter.best") || "{}") || {}; } catch (e) { /* private mode */ }
  function saveBest() { try { localStorage.setItem("findTheLetter.best", JSON.stringify(bests)); } catch (e) { /* private mode */ } }
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  // ======================= The game =======================
  let started = false, finished = false;
  let found = [];               // the letters found so far
  let target = null;            // the letter to find now (null between letters)
  let targetSince = 0;          // when the voice last asked for it (or the picture appeared)
  let sayWhenVisible = false;   // wait until the right balloon is on screen before saying the letter
  let spawnClock = 0;           // seconds until the next balloon
  let sinceTarget = 0;          // balloons let go since the last one with the target letter
  let wrongTries = 0;           // wrong balloons for this letter (level 3 gives a hint after 2)
  let praise = null;            // the picture and word shown after a pop
  let elapsed = 0;              // seconds played (levels 2 and 3)
  let score = 0, lives = 0, streak = 0, goldenClock = 0;
  let nextTimer = null;
  const balloons = [], confetti = [], bits = [], floaters = [];

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const usable = () => ALPHABET.filter(l => L.mode !== "picture" || LETTERS[l].picturePuzzle !== false);

  function showLevel() {
    L = LEVELS[level];
    levelMenu.value = String(level);
    levelAbout.textContent = L.about;
    document.getElementById("start-title").textContent = `Level ${level}: ${L.name}`;
    document.getElementById("start-text").textContent =
      L.mode === "picture" ? "Look at the picture. Pop the letter its word starts with."
      : L.lives ? "Pop the right letters. Don't let them float away!"
      : "Listen to the letter, then pop its balloon.";
    againButton.setAttribute("aria-label", L.mode === "picture" ? "Hint: say the letter" : "Say the letter again");
  }

  function stopGame() {
    started = false; finished = false; target = null;
    clearTimeout(nextTimer); stopClip();
    if (window.speechSynthesis) speechSynthesis.cancel();
    balloons.length = 0; confetti.length = 0; bits.length = 0; floaters.length = 0; praise = null;
    hud.hidden = true; againButton.hidden = true; endScreen.hidden = true; overlay.hidden = false;
  }

  function startGame() {
    if (navigator.audioSession) { try { navigator.audioSession.type = "playback"; } catch (e) { /* older phones */ } }
    audio();                    // made during the button tap, so phones allow sound
    if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(""));  // unlocks the stand-in voice
    stopGame();
    overlay.hidden = true;
    started = true;
    found = []; elapsed = 0; score = 0; streak = 0; lives = L.lives || 0;
    goldenClock = 18 + Math.random() * 10; spawnClock = 0;
    hud.hidden = false; againButton.hidden = false;
    updateHud();
    // the sky starts with balloons already in it, so the first letter can be said straight away
    for (let k = 0; k < L.balloons; k++) letGo(false, false, height * (0.92 - 0.5 * k / Math.max(1, L.balloons - 1)));
    spawnClock = L.gap;
    box.scrollIntoView({ block: "center", behavior: "smooth" });
    keepScreenOn();
    const wait = new Promise(r => setTimeout(r, 8000));   // don't wait forever on a slow connection
    Promise.race([loadClips(), wait]).then(() => {
      if (started && !finished && !target) nextLetter();
    });
  }

  // The next letter comes from a balloon that's already on screen, with a few seconds left
  // before it floats away, so the voice can say it straight away. Only if there's none does a
  // new balloon with a fresh letter come up (and the voice waits until it's in view).
  function pickTarget() {
    const recent = found.slice(-5);
    const allowed = l => usable().includes(l) && (L.letters < Infinity ? !found.includes(l) : !recent.includes(l));
    const ceiling = skyTop();   // in level 3, the picture square counts as the top of the sky
    const floating = left => balloons.filter(b => !b.gone && b.letter && onScreen(b) && (b.y - ceiling) / b.speed > left &&
      (!L.pickLow || b.y > height * 0.5) && allowed(b.letter));
    let pool = floating(3);
    if (!pool.length && !L.lives) pool = floating(1.8);   // a little less time is fine, except with lives
    // level 1: no b, d, p or q as the answer while another of them is floating
    const lookAlikeInSky = b => balloons.some(o => o !== b && !o.gone && o.letter && LOOK_ALIKES.includes(o.letter));
    if (L.lookAlikesApart) pool = pool.filter(b => !LOOK_ALIKES.includes(b.letter) || !lookAlikeInSky(b));
    if (pool.length) return pool[Math.floor(Math.random() * pool.length)].letter;
    // none suitable: a new balloon comes up, with a letter that isn't already floating away
    let rest = ALPHABET.filter(l => allowed(l) && !balloons.some(b => !b.gone && b.letter === l));
    if (L.lookAlikesApart && lookAlikeInSky(null)) rest = rest.filter(l => !LOOK_ALIKES.includes(l)) ;
    return rest[Math.floor(Math.random() * rest.length)];
  }

  function nextLetter() {
    target = pickTarget();
    targetSince = performance.now() / 1000;
    wrongTries = 0;
    sinceTarget = 9;            // so the next balloon to come up has this letter
    const b = targetBalloon();
    if (!b) { letGo(true); sayWhenVisible = L.mode === "listen"; }
    else if (onScreen(b)) { sayWhenVisible = false; if (L.mode === "listen") sayLetter(target); }
    else sayWhenVisible = L.mode === "listen";
  }
  const targetBalloon = () => balloons.find(b => b.letter === target && !b.gone);
  const onScreen = b => b.y < height - b.r * 0.6 && b.y > b.r * 0.5;   // the letter is in view

  // Which letter the next balloon gets: the target if it isn't in the sky (at least every
  // second balloon), otherwise a different letter that isn't already floating.
  function chooseLetter(forceTarget) {
    const inSky = new Set(balloons.filter(b => !b.gone).map(b => b.letter));
    if (target && (forceTarget || (!inSky.has(target) && (sinceTarget >= 1 || Math.random() < 0.5)))) {
      sinceTarget = 0;
      return target;
    }
    sinceTarget++;
    let others = ALPHABET.filter(l => l !== target && !inSky.has(l));
    // level 1: letters that look alike never float together
    if (L.lookAlikesApart && ((target && LOOK_ALIKES.includes(target)) || [...inSky].some(l => l && LOOK_ALIKES.includes(l))))
      others = others.filter(l => !LOOK_ALIKES.includes(l));
    return others[Math.floor(Math.random() * others.length)];
  }

  function riseSeconds() {      // levels 4 and 5 get faster with every letter found
    if (!L.speedUp) return L.rise;
    return Math.max(L.fastest, L.rise * Math.pow(1 - L.speedUp, found.length));
  }

  function letGo(forceTarget = false, golden = false, startY = null) {
    const r = balloonSize();
    const y0 = startY ?? height + r * 1.3;
    // Split the sky into lanes and use the lane whose last balloon has floated furthest away.
    const edge = Math.min(60, width * 0.07);         // keep clear of the counter and the 🔊 button
    const lanes = Math.max(3, Math.floor((width - 2 * edge) / (r * 2.1)));
    const laneWidth = (width - 2 * edge) / lanes;
    let best = 0, bestGap = -1;
    for (let i = 0; i < lanes; i++) {
      // how far this lane's nearest balloon is from where the new one starts
      const gap = balloons.filter(b => !b.gone && b.lane === i).reduce((m, b) => Math.min(m, Math.abs(b.y - y0)), 1e9);
      const room = gap + Math.random() * r;            // a little randomness among equally free lanes
      if (room > bestGap) { bestGap = room; best = i; }
    }
    const rise = riseSeconds() * (golden ? 0.75 : 0.9 + Math.random() * 0.2);
    balloons.push({
      letter: golden ? null : chooseLetter(forceTarget), golden,
      colour: golden ? "#ffcc33" : COLOURS[Math.floor(Math.random() * COLOURS.length)],
      r, lane: best, x: edge + (best + 0.5) * laneWidth, y: y0,
      speed: (height + r * 3) / rise,
      swayPhase: Math.random() * Math.PI * 2, swayAmount: r * (0.15 + Math.random() * 0.15),
      wobble: 0, gone: false,
    });
  }

  function tap(px, py) {
    if (!started || finished) return;
    if (onPuzzle(px, py)) return;
    // if balloons overlap, the one whose middle is nearest the finger counts
    let b = null, nearest = 1;
    for (const c of balloons) {
      if (c.gone) continue;
      const dx = (px - drawX(c)) / (c.r * 0.9 + 10), dy = (py - c.y) / (c.r + 10);
      const d = dx * dx + dy * dy;
      if (d <= nearest) { nearest = d; b = c; }
    }
    if (!b) return;
    if (b.golden) { popGolden(b); return; }
    if (!target) return;        // between letters: taps don't count
    if (b.letter === target || (L.mode === "picture" && (LETTERS[target].also || "").includes(b.letter))) pop(b);
    else wrong(b);
  }

  function wrong(b) {
    if (b.wobble > 0.3) return;  // still wobbling: a double tap counts once
    b.wobble = 1;
    wobbleSound();
    wrongTries++;
    if (L.lives) {
      streak = 0;
      loseLife(drawX(b), b.y);
      return;
    }
    const now = performance.now() / 1000;
    if (L.mode === "picture") {                       // a hint after two wrong balloons
      if (wrongTries >= 2 && now > speakingUntil) sayLetter(target);
    } else if (now > speakingUntil) { sayLetter(target); targetSince = now; }
  }

  function loseLife(x, y) {
    lives--;
    lifeLostSound();
    floaters.push({ x, y, text: "💔", life: 1.2, size: 34 });
    updateHud();
    if (lives <= 0) finish();
  }

  function pop(b) {
    b.gone = true;
    sayWhenVisible = false;
    popSound();
    burst(b);
    const letter = target;
    found.push(letter);
    target = null;
    spawnClock = Math.min(spawnClock, 0.1);           // a fresh balloon comes up, ready for the next letter
    let wait = L.nextAfter;
    if (L.score) {
      stopClip(); if (window.speechSynthesis) speechSynthesis.cancel();   // found it: the voice stops at once
      speakingUntil = 0;
      const seconds = performance.now() / 1000 - targetSince;
      const quick = Math.max(0, Math.round(10 - seconds * 2));
      streak++;
      let points = 10 + quick;
      if (streak % 5 === 0) {
        points += 25;
        floaters.push({ x: width / 2, y: height * 0.35, text: `🔥 ${streak} in a row!`, life: 1.6, size: 30 });
        sayPraise();
        showerConfetti(80);
        wait += 1.3;            // time for the praise before the next letter
      }
      score += points;
      floaters.push({ x: drawX(b), y: b.y, text: `+${points}`, life: 1, size: 26 });
      quickChime(streak);
    } else {
      cheerSound();
      if (L.mode === "picture") sayLetter(letter);   // the answer, out loud
      else sayPraise();
      showerConfetti(110);
      praise = { letter, time: 0 };
    }
    updateHud();
    if (found.length >= L.letters) nextTimer = setTimeout(finish, 2600);
    else nextTimer = setTimeout(() => { if (started && !finished) nextLetter(); }, wait * 1000);
  }

  function popGolden(b) {
    b.gone = true;
    popSound(); sparkleSound(); burst(b);
    lives = Math.min(MAX_LIVES, lives + 1);
    score += 25;
    floaters.push({ x: drawX(b), y: b.y, text: "❤️ +25", life: 1.3, size: 28 });
    updateHud();
  }

  function burst(b) {           // bits of balloon flying out
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 220;
      bits.push({ x: drawX(b), y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, colour: b.colour });
    }
  }

  function finish() {
    if (finished) return;
    finished = true; target = null; againButton.hidden = true;
    clearTimeout(nextTimer);
    const title = document.getElementById("end-title"), result = document.getElementById("end-result");
    let newBest = false;
    if (L.score) {
      title.textContent = "Game over!";
      newBest = score > (bests[level] || 0);
      if (newBest) { bests[level] = score; saveBest(); }
      result.textContent = `Score: ${score}` + (newBest ? " · New high score! 🎉" : ` · Best on this device: ${bests[level] || 0}`);
    } else {
      title.textContent = L.mode === "picture" ? `You solved ${found.length} puzzles!` : `You found ${found.length} letters!`;
      if (L.timer) {
        newBest = !bests[level] || elapsed < bests[level];
        if (newBest) { bests[level] = elapsed; saveBest(); }
        result.textContent = `Time: ${clock(elapsed)}` + (newBest ? " · New best time! 🎉" : ` · Best on this device: ${clock(bests[level])}`);
      } else result.textContent = "";
    }
    document.getElementById("found").textContent = found.slice(-30).join(" ");
    endScreen.hidden = false;
    // "Play again" waits a moment, so a child who's still tapping doesn't start again by accident
    replayButton.disabled = true;
    setTimeout(() => { replayButton.disabled = false; }, 1500);
    if (!L.score || newBest) {
      showerConfetti(260); hoorayTune();
      if (L.score) { if (!playClip("praise6")) say("Hooray!"); }
      else if (!playClip("end")) say(`Hooray! You found ${found.length} letters!`);
    } else showerConfetti(80);
  }

  function updateHud() {
    if (L.score) hud.textContent = `${"❤️".repeat(Math.max(0, lives))}  ${score}`;
    else hud.textContent = `⭐ ${found.length} / ${L.letters}` + (L.timer ? `   ⏱ ${clock(elapsed)}` : "");
  }

  function showerConfetti(count) {
    if (calm) count = Math.round(count * 0.25);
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

  function drawBalloon(b, time) {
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
    if (b.golden) {             // a soft glow around the golden balloon
      ctx.fillStyle = `rgba(255, 230, 120, ${0.25 + 0.15 * Math.sin(time * 6)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.25, r * 1.4, 0, 0, Math.PI * 2); ctx.fill();
    }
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
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (b.golden) {
      ctx.font = `${Math.round(r * 0.9)}px ${EMOJI_FONT}`;
      ctx.fillText("⭐", 0, r * 0.05);
    } else {
      ctx.fillStyle = LETTER_COLOUR;
      ctx.font = `bold ${Math.round(r * 1.15)}px ${FONT}`;
      ctx.fillText(b.letter, 0, r * 0.02);
    }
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
    const t = praise.time, life = Math.max(2.6, L.nextAfter);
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
    ctx.font = `${Math.round(size * 0.95)}px ${EMOJI_FONT}`;
    ctx.fillText(l.picture, cx, cy - size * 0.2);
    // the word, with the letter in red
    ctx.font = `bold ${Math.round(size * 0.42)}px ${FONT}`;
    const word = l.word, first = Math.max(0, word.indexOf(praise.letter));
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

  function puzzlePlace() {      // level 3: where the picture sits, below the star counter
    const size = Math.max(72, Math.min(150, Math.min(width, height) * 0.26));   // the square's side
    return { size, cx: width / 2, cy: 56 + size / 2 };
  }
  const skyTop = () => (L.mode === "picture" ? puzzlePlace().cy + puzzlePlace().size / 2 : 0);
  function onPuzzle(x, y) {     // taps on the picture don't count: it sits in front of the balloons
    if (L.mode !== "picture" || !target) return false;
    const p = puzzlePlace();
    return Math.abs(x - p.cx) < p.size / 2 + 4 && Math.abs(y - p.cy) < p.size / 2 + 4;
  }
  function drawPuzzle(time) {   // level 3: the picture to find the letter for, at the top
    if (L.mode !== "picture" || !target || !started || finished) return;
    // a white square with a thick red border, so it doesn't look like a balloon
    const { size, cx, cy } = puzzlePlace();
    const x = cx - size / 2, y = cy - size / 2, border = Math.max(4, size * 0.06);
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.2)"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3;
    ctx.fillStyle = "#e8475f";
    roundRect(x, y, size, size, size * 0.14);
    ctx.shadowColor = "transparent";
    ctx.fillStyle = "#fffdf6";
    roundRect(x + border, y + border, size - 2 * border, size - 2 * border, size * 0.1);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `${Math.round(size * 0.62)}px ${EMOJI_FONT}`;
    ctx.fillText(LETTERS[target].picture, cx, cy + size * 0.04);
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill();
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
  function drawFloaters(dt) {   // points and hearts that float up and fade
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life -= dt; f.y -= 50 * dt;
      if (f.life <= 0) { floaters.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, f.life / 0.4);
      ctx.font = `bold ${f.size}px ${FONT}`;
      ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = "#e8475f"; ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  // ======================= Every frame =======================
  let last = performance.now() / 1000, hudSecond = -1;
  function frame() {
    const time = performance.now() / 1000;
    const dt = Math.min(0.05, time - last);
    last = time;

    if (started && !finished) {
      if (L.timer && target) {
        elapsed += dt;
        if (Math.floor(elapsed) !== hudSecond) { hudSecond = Math.floor(elapsed); updateHud(); }
      }
      spawnClock -= dt;
      if (spawnClock <= 0 && balloons.filter(b => !b.gone && !b.golden).length < L.balloons) {
        letGo();
        spawnClock = L.gap * (L.endless ? riseSeconds() / L.rise : 1) * (0.8 + Math.random() * 0.4);
      }
      if (L.golden && (goldenClock -= dt) <= 0) { letGo(false, true); goldenClock = 20 + Math.random() * 15; }
      if (target) {
        const tb = targetBalloon();
        // level 3: if the right balloon has gone up behind the picture, a fresh one comes up
        if (L.mode === "picture" && !balloons.some(b => !b.gone && b.letter === target && b.y > skyTop() + b.r * 0.3)) letGo(true);
        if (sayWhenVisible && tb && onScreen(tb)) { sayWhenVisible = false; sayLetter(target); targetSince = time; }
        // the voice keeps reminding until the letter is found
        if (L.mode === "listen" && !sayWhenVisible && time - targetSince > REMIND_SECONDS && time > speakingUntil) {
          sayLetter(target); targetSince = time;
        }
      }
    }
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.y -= b.speed * dt;
      b.swayPhase += dt * 1.3;
      b.wobble = Math.max(0, b.wobble - dt * 1.6);
      if (b.gone) { balloons.splice(i, 1); continue; }
      if (b.y < -b.r * 1.2) {                         // floated away into the sky
        balloons.splice(i, 1);
        if (started && !finished && target && b.letter === target && !targetBalloon()) escaped(b);
      }
    }

    drawSky(dt);
    for (const b of balloons) drawBalloon(b, time);
    drawPuzzle(time);           // in front of the balloons
    drawPraise(dt);
    drawConfetti(dt, time);
    drawFloaters(dt);
    requestAnimationFrame(frame);
  }

  // The right balloon floated away: in levels 4 and 5 that costs a life. Either way another one
  // comes straight away, and the voice says the letter again once it's on screen.
  function escaped(b) {
    // a moment's grace after the voice says the letter; level 5 has none, so it can't go on for ever
    const grace = L.endless ? 0 : 2.5;
    if (L.lives && !(L.endless && sayWhenVisible) && performance.now() / 1000 - targetSince > grace) { streak = 0; loseLife(Math.min(width - 30, Math.max(30, drawX(b))), 40); if (finished) return; }
    letGo(true);
    sayWhenVisible = L.mode === "listen";
  }

  // ======================= Buttons and touches =======================
  canvas.addEventListener("pointerdown", e => {
    audio();                    // wakes the sound up again on iPhones after a call or app switch
    const rect = canvas.getBoundingClientRect();
    tap(e.clientX - rect.left, e.clientY - rect.top);
  });
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  playButton.addEventListener("click", startGame);
  replayButton.addEventListener("click", startGame);
  againButton.addEventListener("click", () => {
    audio();
    if (target) { sayLetter(target); if (L.mode === "listen" && !L.score) targetSince = performance.now() / 1000; }
  });
  levelMenu.addEventListener("change", () => {
    level = Number(levelMenu.value) || 1;
    try { localStorage.setItem("findTheLetter.level", String(level)); } catch (e) { /* private mode */ }
    stopGame(); showLevel();
    startDownloads();
  });
  ["pointerdown", "keydown"].forEach(type => document.addEventListener(type, startDownloads, { once: true }));

  // ---- Full screen ----
  const full = document.getElementById("full");
  const canFull = box.requestFullscreen || box.webkitRequestFullscreen;
  if (!canFull) full.hidden = true;                       // iPhones don't allow it for web pages
  full.addEventListener("click", () => {
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else canFull.call(box);
  });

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
    if (document.hidden) { stopClip(); if (window.speechSynthesis) speechSynthesis.cancel(); if (ac) ac.suspend(); }
    else { if (ac) ac.resume().catch(() => {}); if (started && !finished) keepScreenOn(); }
  });

  // after turning the phone mid-game, bring the game back into view
  const resized = () => { resize(); if (started && !finished) box.scrollIntoView({ block: "center" }); };
  if (window.ResizeObserver) new ResizeObserver(resized).observe(canvas);
  else window.addEventListener("resize", resize);
  showLevel();
  resize();
  if (document.fonts) document.fonts.load(`bold 40px "School Letters"`);
  requestAnimationFrame(frame);

  // A hidden test hook: balloonTest.start(), .info(), .tapRight(), .tapWrong(), .tapGolden(), .nearlyDone()
  window.balloonTest = {
    start: startGame,
    info: () => ({ level, target, found: found.slice(), score, lives, elapsed: Math.round(elapsed),
                   sayWhenVisible, balloons: balloons.map(b => [b.golden ? "⭐" : b.letter, Math.round(drawX(b)), Math.round(b.y)]),
                   finished, size: [Math.round(width), Math.round(height)] }),
    tapRight: () => { const b = balloons.find(b => b.letter === target && !b.gone && onScreen(b)); if (b) tap(drawX(b), b.y); return !!b; },
    tapWrong: () => { const b = balloons.find(b => b.letter && b.letter !== target && !b.gone && onScreen(b)); if (b) tap(drawX(b), b.y); return !!b; },
    tapGolden: () => { const b = balloons.find(b => b.golden && !b.gone && onScreen(b)); if (b) tap(drawX(b), b.y); return !!b; },
    nearlyDone: () => { if (L.letters < Infinity) found = usable().filter(l => l !== target).slice(0, L.letters - 1); },
    golden: () => letGo(false, true),
  };
})();
