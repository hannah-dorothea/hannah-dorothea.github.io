// HIIT timer: exercise, rest, repeat, with spoken and visual warnings.
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // ---------- Settings (saved in this browser) ----------
  const KEY = "hiitTimer.settings";
  const DEFAULTS = {
    work: 60, rest: 20, rounds: 8, prep: 10, warnSecs: 5,
    voice: true, beeps: true,
    music: "pump", musicVol: 0.6, cueVol: 0.9,
  };
  let S = { ...DEFAULTS };
  try { S = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch (e) { /* use defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };

  const NUMBERS = ["work", "rest", "rounds", "prep", "warnSecs"];
  const CHECKS = ["voice", "beeps"];

  function clampField(id, value) {
    const el = $(id);
    const v = Math.round(Number(value));
    return Math.min(Number(el.max), Math.max(Number(el.min), isNaN(v) ? DEFAULTS[id] : v));
  }

  function showSettings() {
    NUMBERS.forEach((k) => ($(k).value = S[k]));
    CHECKS.forEach((k) => ($(k).checked = S[k]));
    document.querySelectorAll('input[name="music"]').forEach((r) => (r.checked = r.value === S.music));
    $("musicVol").value = S.musicVol;
    $("cueVol").value = S.cueVol;
    const total = S.prep + S.rounds * S.work + (S.rounds - 1) * S.rest;
    $("summary").textContent = `Total workout: ${clock(total)} (${S.rounds} × ${S.work} s exercise, ${S.rest} s rest in between).`;
    if (status === "idle") showIdle();
  }

  NUMBERS.forEach((k) => $(k).addEventListener("change", () => { S[k] = clampField(k, $(k).value); save(); showSettings(); }));
  CHECKS.forEach((k) => $(k).addEventListener("change", () => { S[k] = $(k).checked; save(); }));
  document.querySelectorAll("[data-for]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.for;
    S[k] = clampField(k, S[k] + Number(b.dataset.d)); save(); showSettings();
  }));
  document.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => {
    const [w, r] = b.dataset.preset.split(",").map(Number);
    S.work = w; S.rest = r; save(); showSettings();
  }));
  document.querySelectorAll('input[name="music"]').forEach((r) => r.addEventListener("change", () => {
    S.music = r.value; save();
    if (status === "running" || previewing === "work") startMusic();
  }));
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

  // Exercise uses the chosen style; rest and get ready use the calm rest tune.
  function wantedTune() {
    if (previewing === "rest") return "rest";
    if (S.music === "off") return null;
    if (previewing) return S.music;
    const ph = phases[idx];
    return status === "running" && ph && ph.type !== "work" ? "rest" : S.music;
  }

  function startMusic() {
    if (!ac) return;
    const tune = wantedTune();
    if (!tune) { HiitMusic.stop(); return; }
    if (HiitMusic.playing() !== tune) HiitMusic.play(tune);
    musicLevel();
  }

  // Two "Listen" buttons: one for the exercise music, one for the rest tune.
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
  function endPreview() { setPreview(false); }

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
  // A workout is a list of phases: get ready, exercise, rest, exercise, rest, ... exercise.
  let phases = [], idx = 0, phaseEnd = 0, pausedLeft = 0, lastSec = null, status = "idle", loop = null;

  function buildPhases() {
    const p = [];
    if (S.prep > 0) p.push({ type: "prep", dur: S.prep, round: 1 });
    for (let r = 1; r <= S.rounds; r++) {
      p.push({ type: "work", dur: S.work, round: r });
      if (r < S.rounds && S.rest > 0) p.push({ type: "rest", dur: S.rest, round: r + 1 });
    }
    return p;
  }

  const LABEL = { prep: "Get ready", work: "Exercise", rest: "Rest", done: "Finished!" };
  const roundName = (r) => (r === S.rounds && S.rounds > 1 ? "Last round" : `Round ${r}`);

  function clock(secs) {
    secs = Math.max(0, Math.ceil(secs));
    const m = Math.floor(secs / 60), s = secs % 60;
    return m ? `${m}:${String(s).padStart(2, "0")}` : String(s);
  }

  function setPanel(type) {
    $("panel").className = `hiit phase-${type}`;
  }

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
    phases = buildPhases(); idx = 0;
    setPanel("idle");
    $("phase").textContent = "Ready when you are";
    $("round").textContent = `${S.rounds} rounds`;
    $("time").textContent = clock(S.work);
    $("next").textContent = `${S.work} s exercise · ${S.rest} s rest`;
    $("warn").textContent = "";
    $("total").textContent = "";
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
    $("phase").textContent = LABEL[ph.type];
    $("round").textContent = `Round ${ph.round} of ${S.rounds}`;
    const after = phases[idx + 1];
    $("next").textContent = after ? (after.type === "work" ? `Next: ${roundName(after.round)}` : `Next: ${after.dur} s rest`) : "Next: finish!";
    $("warn").textContent = "";
    drawBar();
    startMusic(); // switches between the exercise music and the rest tune
    // A short "flash" so the change of phase catches your eye.
    $("panel").classList.add("flash");
    setTimeout(() => $("panel").classList.remove("flash"), 600);

    if (ph.type === "work") { beep(1320, 0.5); say(ph.round === S.rounds && S.rounds > 1 ? "Last round. Go!" : "Go!"); }
    else if (ph.type === "rest") { beep(660, 0.6); say("Rest"); }
    else { say("Get ready"); }
    musicLevel();
  }

  function finish() {
    status = "done";
    clearInterval(loop);
    setPanel("done");
    $("phase").textContent = LABEL.done;
    $("round").textContent = `${S.rounds} rounds done`;
    $("time").textContent = "🌻";
    $("next").textContent = "Finished";
    $("warn").textContent = "";
    $("total").textContent = "";
    setRing(1);
    idx = phases.length; drawBar();
    beep(1320, 0.15); beep(1568, 0.15, 0.18); beep(2093, 0.5, 0.36);
    $("live").textContent = "Finished"; // for screen readers; the voice stays quiet
    HiitMusic.stop();
    keepAwake(false);
    $("start").textContent = "▶ Start again";
    $("skip").disabled = true;
    $("settings").disabled = false;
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
    // Visual warning: the coming change is shown big above the numbers.
    const warnFrom = Math.max(S.warnSecs, 3);
    if (sec <= warnFrom && sec < ph.dur) {
      panel.classList.add("warn");
      $("warn").textContent = !after ? "Almost done!" : after.type === "rest" ? "Rest soon" : `${roundName(after.round)} soon`;
    } else panel.classList.remove("warn");

    // Spoken warning.
    if (S.warnSecs > 0 && sec === S.warnSecs && sec < ph.dur) {
      if (!after) say(`Last ${sec} seconds. Keep going!`);
      else if (after.type === "rest") say(`Rest in ${sec}`);
      else say(`${roundName(after.round)} in ${sec}`);
    }

    // Last three seconds: beep and pulse.
    if (sec <= 3 && sec >= 1) {
      beep(880, 0.12);
      panel.classList.remove("pulse");
      void panel.offsetWidth; // restart the animation
      panel.classList.add("pulse");
    }
  }

  function start() {
    initAudio();
    if (previewing) endPreview();
    phases = buildPhases();
    status = "running";
    $("settings").disabled = true;
    $("start").textContent = "❚❚ Pause";
    $("skip").disabled = false;
    $("reset").disabled = false;
    enterPhase(0, performance.now()); // this also starts the music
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
    $("phase").textContent = `${LABEL[phases[idx].type]} (paused)`;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    musicLevel();
    keepAwake(false);
  }

  function resume() {
    initAudio();
    status = "running";
    phaseEnd = performance.now() + pausedLeft;
    $("start").textContent = "❚❚ Pause";
    $("phase").textContent = LABEL[phases[idx].type];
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
    $("settings").disabled = false;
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
    if (e.code !== "Space" || /INPUT|BUTTON|TEXTAREA/.test(e.target.tagName)) return;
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

  showSettings();
})();
