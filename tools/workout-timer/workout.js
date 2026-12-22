// Workout timer: build workouts from blocks of high, low and rest steps, save them in a library.
// The sound, music and screen-awake parts are the same as in the simple interval timer.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // ---------- Saved in this browser (its own names, separate from the simple timer) ----------
  const KEY = "workoutTimer.settings";
  const LIB_KEY = "workoutTimer.library";
  const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; } };
  const store = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ } };

  // A workout: get ready, warm-up, blocks (each a list of steps, repeated), cycles, cool-down.
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const EXAMPLES = [
    { name: "Example: Bike Intervals", prep: 10, warmup: 180, cooldown: 180, cycles: 2, cycleRest: 60, blocks: [
      { reps: 4, steps: [{ type: "high", secs: 10 }, { type: "low", secs: 20 }] },
      { reps: 4, steps: [{ type: "high", secs: 15 }, { type: "low", secs: 45 }] },
    ] },
    { name: "Example: Tabata", prep: 10, warmup: 0, cooldown: 0, cycles: 1, cycleRest: 0, blocks: [
      { reps: 8, steps: [{ type: "high", secs: 20 }, { type: "rest", secs: 10 }] },
    ] },
    { name: "Example: Circuits", prep: 10, warmup: 300, cooldown: 900, cycles: 1, cycleRest: 0, blocks: [
      { reps: 16, steps: [{ type: "high", secs: 60 }, { type: "rest", secs: 20 }] },
    ] },
  ];

  let library = load(LIB_KEY, null);
  if (!Array.isArray(library)) { library = EXAMPLES.map((w) => ({ ...w, id: newId() })); store(LIB_KEY, library); }

  const DEFAULTS = { voice: true, beeps: true, warnSecs: 5, music: "pump", musicVol: 0.6, cueVol: 0.9 };
  let S = { ...DEFAULTS, ...load(KEY, {}) };
  // W is the workout on screen. It is kept between visits even if it isn't saved to the library.
  let W = S.current || JSON.parse(JSON.stringify(library[0] || EXAMPLES[0]));
  const save = () => { S.current = W; store(KEY, S); };

  // ---------- Times: "90" or "1:30" ----------
  function parseTime(text) {
    const t = String(text).trim();
    let secs;
    if (t.includes(":")) { const [m, s] = t.split(":"); secs = Number(m || 0) * 60 + Number(s || 0); }
    else secs = Number(t);
    return isNaN(secs) ? null : Math.min(3600, Math.max(0, Math.round(secs)));
  }
  function clock(secs) {
    secs = Math.max(0, Math.ceil(secs));
    const m = Math.floor(secs / 60), s = secs % 60;
    return m ? `${m}:${String(s).padStart(2, "0")}` : String(s);
  }
  const showTime = (secs) => (secs >= 60 ? clock(secs) : String(secs));
  function inWords(secs) {
    const m = Math.floor(secs / 60), s = secs % 60;
    return [m && `${m} min`, s && `${s} s`].filter(Boolean).join(" ") || "0 s";
  }

  // ---------- The workout as a list of phases ----------
  const TYPE_NAME = { prep: "Get ready", warm: "Warm-up", high: "High intensity", low: "Low intensity", rest: "Rest", cool: "Cool-down" };
  const SHORT = { high: "High", low: "Low", rest: "Rest" };

  function buildPhases(w) {
    const p = [];
    if (w.prep > 0) p.push({ type: "prep", dur: w.prep });
    if (w.warmup > 0) p.push({ type: "warm", dur: w.warmup });
    for (let c = 1; c <= w.cycles; c++) {
      w.blocks.forEach((b, bi) => {
        for (let r = 1; r <= b.reps; r++) {
          b.steps.forEach((st) => { if (st.secs > 0) p.push({ type: st.type, dur: st.secs, cycle: c, block: bi + 1, rep: r, reps: b.reps }); });
        }
      });
      if (c < w.cycles && w.cycleRest > 0) p.push({ type: "rest", dur: w.cycleRest, between: true, cycle: c });
    }
    if (w.cooldown > 0) p.push({ type: "cool", dur: w.cooldown });
    return p;
  }
  const totalOf = (w) => buildPhases(w).reduce((a, ph) => a + ph.dur, 0);

  // ---------- Showing and editing the workout ----------
  function el(tag, props = {}, ...kids) {
    const e = document.createElement(tag);
    Object.entries(props).forEach(([k, v]) => (k.includes("-") ? e.setAttribute(k, v) : (e[k] = v)));
    kids.forEach((k) => e.append(k));
    return e;
  }

  function stepRow(bi, si, st) {
    const sel = el("select", { "aria-label": "Kind of step" });
    ["high", "low", "rest"].forEach((t) => sel.append(el("option", { value: t, textContent: TYPE_NAME[t], selected: st.type === t })));
    sel.addEventListener("change", () => { st.type = sel.value; changed(true); });
    const secs = el("input", { type: "text", className: "wt-time", inputMode: "numeric", value: showTime(st.secs) });
    secs.setAttribute("aria-label", "Length");
    secs.addEventListener("change", () => { const v = parseTime(secs.value); if (v !== null) st.secs = v; changed(true); });
    const del = el("button", { type: "button", className: "wt-x", textContent: "×", title: "Remove this step" });
    del.setAttribute("aria-label", "Remove this step");
    del.addEventListener("click", () => { W.blocks[bi].steps.splice(si, 1); changed(true); });
    return el("div", { className: `wt-step ${st.type}` }, sel, secs, el("span", { className: "small", textContent: "seconds" }), del);
  }

  function blockCard(b, bi) {
    const reps = el("input", { type: "number", min: 1, max: 50, value: b.reps, inputMode: "numeric" });
    reps.style.width = "4rem";
    reps.setAttribute("aria-label", `Block ${bi + 1}: how many times`);
    reps.addEventListener("change", () => { b.reps = Math.min(50, Math.max(1, Math.round(Number(reps.value)) || 1)); changed(true); });
    const remove = el("button", { type: "button", textContent: "Remove block" });
    remove.addEventListener("click", () => { W.blocks.splice(bi, 1); changed(true); });
    const add = el("button", { type: "button", textContent: "+ Add step" });
    add.addEventListener("click", () => {
      const last = b.steps[b.steps.length - 1];
      b.steps.push({ type: last && last.type === "high" ? "low" : "high", secs: 20 });
      changed(true);
    });
    const blockSecs = b.reps * b.steps.reduce((a, s) => a + s.secs, 0);
    return el("div", { className: "wt-block" },
      el("div", { className: "wt-block-head" },
        el("b", { textContent: `Block ${bi + 1}` }),
        el("label", {}, "Repeat ", reps, " times"),
        el("span", { className: "small", textContent: inWords(blockSecs) }),
        remove),
      ...b.steps.map((st, si) => stepRow(bi, si, st)),
      add);
  }

  function showWorkout() {
    $("name").value = W.name || "";
    ["prep", "warmup", "cooldown", "cycleRest"].forEach((k) => ($(k).value = showTime(W[k])));
    $("cycles").value = W.cycles;
    $("blocks").replaceChildren(...W.blocks.map(blockCard));
    const total = totalOf(W);
    $("summary").textContent = total ? `Total workout: ${clock(total)}` : "Add a block with at least one step to start.";
    $("start").disabled = !total && status === "idle";
    showLibrary();
    if (status === "idle") showIdle();
  }

  // Called after every change. "rebuild" redraws the blocks (needed when steps are added or removed).
  function changed(rebuild) {
    save();
    if (rebuild) showWorkout();
    else { showLibrary(); if (status === "idle") showIdle(); }
  }

  ["prep", "warmup", "cooldown", "cycleRest"].forEach((k) => $(k).addEventListener("change", () => {
    const v = parseTime($(k).value); if (v !== null) W[k] = v; changed(true);
  }));
  $("cycles").addEventListener("change", () => { W.cycles = Math.min(20, Math.max(1, Math.round(Number($("cycles").value)) || 1)); changed(true); });
  $("name").addEventListener("input", () => { W.name = $("name").value; changed(false); });
  $("addBlock").addEventListener("click", () => {
    W.blocks.push({ reps: 4, steps: [{ type: "high", secs: 20 }, { type: "low", secs: 40 }] });
    changed(true);
  });

  // ---------- My workouts (the library) ----------
  const same = (a, b) => JSON.stringify({ ...a, id: 0 }) === JSON.stringify({ ...b, id: 0 });

  function showLibrary() {
    const list = $("library");
    list.replaceChildren(...library.map((w, i) => {
      const open = el("button", { type: "button", className: "wt-open" + (w.id === W.id ? " current" : "") },
        el("span", { textContent: w.name || "Untitled" }), el("span", { className: "wt-len", textContent: clock(totalOf(w)) }));
      open.addEventListener("click", () => {
        if (W.id !== w.id && unsaved() && !confirm("Your changes to this workout aren't saved. Open the other one anyway?")) return;
        W = JSON.parse(JSON.stringify(w)); changed(true);
      });
      const del = el("button", { type: "button", className: "wt-x", textContent: "×", title: `Delete "${w.name}"` });
      del.setAttribute("aria-label", `Delete ${w.name}`);
      del.addEventListener("click", () => {
        if (!confirm(`Delete "${w.name || "Untitled"}" from your workouts?`)) return;
        library.splice(i, 1); store(LIB_KEY, library);
        if (W.id === w.id) delete W.id;
        changed(true);
      });
      return el("li", {}, open, del);
    }));
    if (!library.length) list.append(el("li", { className: "small", textContent: "No saved workouts yet." }));
    $("saved").textContent = unsaved() ? "Not saved yet" : "Saved ✓";
  }

  function unsaved() {
    const kept = library.find((w) => w.id === W.id);
    return !kept || !same(kept, W);
  }

  function saveToLibrary(asCopy) {
    if (!W.name || !W.name.trim()) { W.name = "My workout"; }
    if (asCopy || !W.id || !library.some((w) => w.id === W.id)) {
      if (asCopy) W.name = W.name + " (copy)";
      W.id = newId();
      library.push(JSON.parse(JSON.stringify(W)));
    } else {
      library[library.findIndex((w) => w.id === W.id)] = JSON.parse(JSON.stringify(W));
    }
    store(LIB_KEY, library);
    changed(true);
  }
  $("save").addEventListener("click", () => saveToLibrary(false));
  $("saveCopy").addEventListener("click", () => saveToLibrary(true));
  $("new").addEventListener("click", () => {
    if (unsaved() && !confirm("Your changes to this workout aren't saved. Start a new one anyway?")) return;
    W = { name: "", prep: 10, warmup: 0, cooldown: 0, cycles: 1, cycleRest: 0,
      blocks: [{ reps: 4, steps: [{ type: "high", secs: 20 }, { type: "low", secs: 40 }] }] };
    changed(true);
    $("name").focus();
  });

  // ---------- Sound settings ----------
  $("voice").checked = S.voice; $("beeps").checked = S.beeps; $("warnSecs").value = S.warnSecs;
  $("musicVol").value = S.musicVol; $("cueVol").value = S.cueVol;
  ["voice", "beeps"].forEach((k) => $(k).addEventListener("change", () => { S[k] = $(k).checked; save(); }));
  $("warnSecs").addEventListener("change", () => {
    S.warnSecs = Math.min(30, Math.max(0, Math.round(Number($("warnSecs").value)) || 0));
    $("warnSecs").value = S.warnSecs; save();
  });
  document.querySelectorAll('input[name="music"]').forEach((r) => {
    r.checked = r.value === S.music;
    r.addEventListener("change", () => {
      S.music = r.value; save();
      if (status === "running" || previewing === "work") startMusic();
    });
  });
  $("musicVol").addEventListener("input", () => { S.musicVol = Number($("musicVol").value); save(); musicLevel(); });
  $("cueVol").addEventListener("input", () => { S.cueVol = Number($("cueVol").value); save(); if (cueGain) cueGain.gain.value = S.cueVol; });

  // ---------- Sound: beeps, voice and music ----------
  let ac = null, cueGain = null, speaking = false, previewing = false;

  function initAudio() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      cueGain = ac.createGain();
      cueGain.gain.value = S.cueVol;
      cueGain.connect(ac.destination);
      HiitMusic.init(ac);
    }
    if (ac.state === "suspended") ac.resume();
  }

  function beep(freq, length, when = 0) {
    if (!ac || !S.beeps) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.6, t + 0.01);
    g.gain.setValueAtTime(0.6, t + length - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(cueGain);
    o.start(t); o.stop(t + length + 0.02);
  }

  // Pick an English voice, Australian if there is one.
  let voice = null;
  function pickVoice() {
    if (!("speechSynthesis" in window)) return;
    const vs = speechSynthesis.getVoices();
    voice = vs.find((v) => /^en[-_]AU/i.test(v.lang)) || vs.find((v) => /^en[-_]GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
  }
  if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

  function say(text) {
    $("live").textContent = text;
    if (!S.voice || !("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    u.rate = 1.05;
    u.volume = S.cueVol;
    u.onstart = () => { speaking = true; musicLevel(); };
    u.onend = u.onerror = () => { speaking = false; musicLevel(); };
    speechSynthesis.speak(u);
  }

  // Music is quieter while the voice speaks.
  function musicLevel() {
    if (!ac) return;
    let level = S.musicVol * 0.5;
    if (speaking) level *= 0.35;
    if (status === "paused") level = 0;
    HiitMusic.setLevel(level);
  }

  // Moving (high, low, warm-up) uses the chosen style; rest, get ready and cool-down use the calm tune.
  function wantedTune() {
    if (previewing === "rest") return "rest";
    if (S.music === "off") return null;
    if (previewing) return S.music;
    const ph = phases[idx];
    return status === "running" && ph && (ph.type === "rest" || ph.type === "prep" || ph.type === "cool") ? "rest" : S.music;
  }

  function startMusic() {
    if (!ac) return;
    const tune = wantedTune();
    if (!tune) { HiitMusic.stop(); return; }
    if (HiitMusic.playing() !== tune) HiitMusic.play(tune);
    musicLevel();
  }

  const PREVIEW_LABEL = { work: "▶ Listen", rest: "▶ Rest music" };
  function setPreview(which) {
    previewing = which;
    $("preview").textContent = which === "work" ? "■ Stop" : PREVIEW_LABEL.work;
    $("previewRest").textContent = which === "rest" ? "■ Stop" : PREVIEW_LABEL.rest;
  }
  ["work", "rest"].forEach((which) => {
    $(which === "work" ? "preview" : "previewRest").addEventListener("click", () => {
      if (status === "running") return;
      initAudio();
      setPreview(previewing === which ? false : which);
      if (previewing && wantedTune()) startMusic(); else { setPreview(false); HiitMusic.stop(); }
    });
  });

  // ---------- Keep the screen awake while the timer runs ----------
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && "wakeLock" in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => (wakeLock = null));
      } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) { /* not supported or not allowed */ }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && status === "running") keepAwake(true);
  });

  // ---------- The timer itself ----------
  let phases = [], idx = 0, phaseEnd = 0, pausedLeft = 0, lastSec = null, status = "idle", loop = null;

  function where(ph) {
    if (ph.block == null) return ph.between ? `After cycle ${ph.cycle} of ${W.cycles}` : "";
    const parts = [];
    if (W.cycles > 1) parts.push(`Cycle ${ph.cycle} of ${W.cycles}`);
    if (W.blocks.length > 1) parts.push(`Block ${ph.block}`);
    parts.push(`${ph.rep} of ${ph.reps}`);
    return parts.join(" · ");
  }
  const nextText = (ph) => (ph ? `Next: ${TYPE_NAME[ph.type]} ${inWords(ph.dur)}` : "Next: finish!");
  const soonText = (ph) => (!ph ? "Almost done!" : `${SHORT[ph.type] || TYPE_NAME[ph.type]} soon`);
  const spoken = { prep: "Get ready", warm: "Warm up", high: "High!", low: "Low", rest: "Rest", cool: "Cool down" };

  function setPanel(type) { $("panel").className = `hiit phase-${type}`; }

  function drawBar() {
    const bar = $("bar");
    bar.innerHTML = "";
    phases.forEach((ph, i) => {
      const seg = document.createElement("span");
      seg.className = `seg seg-${ph.type}` + (i < idx ? " past" : i === idx && status !== "idle" ? " now" : "");
      seg.style.flexGrow = ph.dur;
      bar.appendChild(seg);
    });
  }

  function showIdle() {
    phases = buildPhases(W); idx = 0;
    setPanel("idle");
    $("phase").textContent = W.name || "Ready when you are";
    $("round").textContent = "";
    $("time").textContent = clock(totalOf(W));
    $("next").textContent = phases.length ? `Starts with: ${TYPE_NAME[phases[0].type]}` : "";
    $("warn").textContent = "";
    $("total").textContent = "Total workout";
    setRing(1);
    drawBar();
  }

  const CIRC = 2 * Math.PI * 90;
  function setRing(fraction) {
    $("ring").style.strokeDasharray = CIRC;
    $("ring").style.strokeDashoffset = CIRC * (1 - fraction);
  }

  function enterPhase(i, startAt) {
    idx = i;
    const ph = phases[idx];
    phaseEnd = startAt + ph.dur * 1000;
    lastSec = null;
    setPanel(ph.type);
    $("phase").textContent = TYPE_NAME[ph.type];
    $("round").textContent = where(ph);
    $("next").textContent = nextText(phases[idx + 1]);
    $("warn").textContent = "";
    drawBar();
    startMusic();
    $("panel").classList.add("flash");
    setTimeout(() => $("panel").classList.remove("flash"), 600);

    if (ph.type === "high") beep(1320, 0.5);
    else if (ph.type === "low") beep(990, 0.4);
    else if (ph.type === "rest") beep(660, 0.6);
    say(ph.between ? "Rest between cycles" : spoken[ph.type]);
    musicLevel();
  }

  function finish() {
    status = "done";
    clearInterval(loop);
    setPanel("done");
    $("phase").textContent = "Finished!";
    $("round").textContent = W.name || "";
    $("time").textContent = "🌻";
    $("next").textContent = "Well done";
    $("warn").textContent = "";
    $("total").textContent = "";
    setRing(1);
    idx = phases.length; drawBar();
    beep(1320, 0.15); beep(1568, 0.15, 0.18); beep(2093, 0.5, 0.36);
    $("live").textContent = "Finished";
    HiitMusic.stop();
    keepAwake(false);
    $("start").textContent = "▶ Start again";
    $("skip").disabled = true;
    $("settings").classList.remove("locked");
  }

  // Called 20 times a second while running.
  function tick() {
    const now = performance.now();
    while (now >= phaseEnd) {
      if (idx + 1 >= phases.length) { finish(); return; }
      enterPhase(idx + 1, phaseEnd);
    }
    const ph = phases[idx];
    const left = (phaseEnd - now) / 1000;
    setRing(left / ph.dur);
    $("time").textContent = clock(left);
    const restOfWorkout = phases.slice(idx + 1).reduce((a, p) => a + p.dur, 0) + left;
    $("total").textContent = `Workout left: ${clock(restOfWorkout)}`;
    const sec = Math.ceil(left);
    if (sec !== lastSec) { lastSec = sec; everySecond(ph, sec); }
  }

  function everySecond(ph, sec) {
    const after = phases[idx + 1];
    const panel = $("panel");
    const warnFrom = Math.max(S.warnSecs, 3);
    if (sec <= warnFrom && sec < ph.dur) {
      panel.classList.add("warn");
      $("warn").textContent = soonText(after);
    } else panel.classList.remove("warn");

    // Spoken warning, only when there's time to say it.
    if (S.warnSecs > 0 && sec === S.warnSecs && sec < ph.dur && ph.dur >= 8) {
      if (!after) say(`Last ${sec} seconds. Keep going!`);
      else say(`${SHORT[after.type] || TYPE_NAME[after.type]} in ${sec}`);
    }

    if (sec <= 3 && sec >= 1) {
      beep(880, 0.12);
      panel.classList.remove("pulse");
      void panel.offsetWidth;
      panel.classList.add("pulse");
    }
  }

  function start() {
    phases = buildPhases(W);
    if (!phases.length) return;
    initAudio();
    if (previewing) setPreview(false);
    status = "running";
    $("settings").classList.add("locked");
    $("start").textContent = "❚❚ Pause";
    $("skip").disabled = false;
    $("reset").disabled = false;
    enterPhase(0, performance.now());
    clearInterval(loop);
    loop = setInterval(tick, 50);
    tick();
    keepAwake(true);
  }

  function pause() {
    status = "paused";
    pausedLeft = phaseEnd - performance.now();
    clearInterval(loop);
    $("start").textContent = "▶ Resume";
    $("phase").textContent = `${TYPE_NAME[phases[idx].type]} (paused)`;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    musicLevel();
    keepAwake(false);
  }

  function resume() {
    initAudio();
    status = "running";
    phaseEnd = performance.now() + pausedLeft;
    $("start").textContent = "❚❚ Pause";
    $("phase").textContent = TYPE_NAME[phases[idx].type];
    if (S.music !== "off" && !HiitMusic.isPlaying()) startMusic();
    musicLevel();
    loop = setInterval(tick, 50);
    keepAwake(true);
  }

  function reset() {
    clearInterval(loop);
    status = "idle";
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    HiitMusic.stop();
    keepAwake(false);
    $("start").textContent = "▶ Start";
    $("skip").disabled = true;
    $("reset").disabled = true;
    $("settings").classList.remove("locked");
    showIdle();
  }

  function skip() {
    if (status === "paused") resume();
    if (status !== "running") return;
    if (idx + 1 >= phases.length) { finish(); return; }
    enterPhase(idx + 1, performance.now());
  }

  $("start").addEventListener("click", () => {
    if (status === "running") pause();
    else if (status === "paused") resume();
    else start();
  });
  $("skip").addEventListener("click", skip);
  $("reset").addEventListener("click", reset);
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || /INPUT|BUTTON|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    e.preventDefault();
    $("start").click();
  });

  // Full screen (not available on iPhone, so the button hides itself there).
  const panel = $("panel");
  const canFull = panel.requestFullscreen || panel.webkitRequestFullscreen;
  if (!canFull) $("full").hidden = true;
  $("full").addEventListener("click", () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else canFull.call(panel);
  });

  showWorkout();
})();
