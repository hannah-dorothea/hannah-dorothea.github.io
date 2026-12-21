// Background music for the HIIT timer.
// Nothing is downloaded: every drum hit and note is made by the browser's
// Web Audio "synthesiser" as it plays. Three original exercise styles
// (pump, groove, chill) and one calm tune for rest (rest).
(function () {
  "use strict";

  let ac = null;          // the audio context (the browser's sound engine)
  let out = null;         // music volume
  let tone = null;        // a tone filter (left open)
  let noise = null;       // one second of white noise, for drums
  let timer = null;       // the scheduler's heartbeat
  let style = null;       // the style that is playing
  let step = 0;           // which sixteenth note comes next
  let nextTime = 0;       // when (in audio time) it should sound

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);   // note number to frequency

  function init(context) {
    ac = context;
    tone = ac.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 18000;
    out = ac.createGain();
    out.gain.value = 0;
    out.connect(tone);
    tone.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  // ---------- Instruments ----------
  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function kick(t, v = 1) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    env(g, t, 0.9 * v, 0.003, 0.32);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + 0.4);
  }
  function noiseHit(t, type, freq, q, v, decay) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise;
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    env(g, t, v, 0.002, decay);
    s.connect(f).connect(g).connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + decay + 0.05);
  }
  function snare(t, v = 1) {
    noiseHit(t, "bandpass", 1800, 0.8, 0.5 * v, 0.16);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "triangle"; o.frequency.value = 190;
    env(g, t, 0.3 * v, 0.002, 0.08);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.12);
  }
  function clap(t, v = 1) {
    for (let i = 0; i < 3; i++) noiseHit(t + i * 0.011, "bandpass", 1300, 1.2, 0.45 * v, i === 2 ? 0.14 : 0.02);
  }
  function hat(t, v = 1, open = false) {
    noiseHit(t, "highpass", 7500, 0.7, 0.22 * v, open ? 0.22 : 0.04);
  }
  function synth(t, midi, len, v, wave, cutoff, attack = 0.005) {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = wave; o.frequency.value = mtof(midi);
    f.type = "lowpass"; f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff / 4), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + attack);
    g.gain.setValueAtTime(v, t + Math.max(attack, len - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.08);
    o.connect(f).connect(g).connect(out);
    o.start(t); o.stop(t + len + 0.1);
  }
  const chord = (t, notes, len, v, wave, cutoff, attack) =>
    notes.forEach((n) => synth(t, n, len, v, wave, cutoff, attack));

  // A small repeatable "random" number, so melodies loop the same way each time.
  const rand = (n) => { const x = Math.sin(n * 91.7) * 43758.5; return x - Math.floor(x); };

  // ---------- Styles ----------
  // Each style gets the step number (16 steps per bar), the time to play at,
  // and the length of one step in seconds.
  const STYLES = {
    // Fast dance beat: A minor, F, C, G.
    pump: {
      bpm: 128,
      chords: [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]],
      roots: [33, 29, 36, 31],
      play(s, t, sd) {
        const bar = Math.floor(s / 16) % 4, i = s % 16;
        const c = this.chords[bar], r = this.roots[bar];
        if (i % 4 === 0) kick(t);
        if (i === 4 || i === 12) clap(t, 0.8);
        if (i % 4 === 2) hat(t, 0.8, true); else if (i % 2 === 1) hat(t, 0.35);
        if (i % 4 === 2) synth(t, r + 12, sd * 1.6, 0.28, "sawtooth", 900);
        if (i === 15) synth(t, r + 24, sd * 0.9, 0.18, "sawtooth", 1200);
        if (i % 2 === 0) {
          const arp = [0, 1, 2, 1, 2, 1, 0, 2][i / 2];
          synth(t, c[arp] + 12, sd * 1.2, 0.07, "square", 2600);
        }
        if (i === 0) chord(t, c, sd * 15, 0.035, "sawtooth", 1400, 0.2);
      },
    },
    // Funky: D minor 7 and G 7, with a busy bass line.
    groove: {
      bpm: 104,
      chords: [[62, 65, 69, 72], [59, 62, 65, 69]],
      roots: [38, 43],
      bass: [[0, 0, 2], [3, 12, 1], [6, 10, 1], [8, 7, 1.5], [10, 0, 2], [13, 3, 1], [14, 5, 1]],
      play(s, t, sd) {
        const bar = Math.floor(s / 16) % 2, i = s % 16;
        const c = this.chords[bar], r = this.roots[bar];
        if (i === 0 || i === 7 || i === 10) kick(t, 0.9);
        if (i === 4 || i === 12) snare(t);
        if (i === 9 || i === 15) snare(t, 0.15);
        hat(t, i % 2 === 0 ? 0.6 : 0.3, i === 14);
        for (const [st, off, len] of this.bass) if (st === i) synth(t, r + off - 12, sd * len, 0.32, "sawtooth", 700);
        if (i === 3 || i === 6 || i === 11) chord(t, c, sd * 0.7, 0.05, "square", 2200);
      },
    },
    // Gentle lo-fi: F major 7, E minor 7, D minor 7, C major 7, with a little swing.
    chill: {
      bpm: 84,
      swing: 0.28,
      chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
      roots: [41, 40, 38, 36],
      play(s, t, sd) {
        const bar = Math.floor(s / 16) % 4, i = s % 16;
        const c = this.chords[bar], r = this.roots[bar];
        if (i === 0 || i === 10) kick(t, 0.6);
        if (i === 4 || i === 12) noiseHit(t, "bandpass", 2500, 2, 0.25, 0.06);
        if (i % 2 === 0) hat(t, 0.25);
        if (i === 0) chord(t, c, sd * 15, 0.05, "triangle", 1800, 0.3);
        if (i === 0) synth(t, r - 12, sd * 6, 0.35, "sine", 400);
        if (i === 10) synth(t, r - 12, sd * 4, 0.3, "sine", 400);
        if ([2, 6, 8, 14].includes(i) && rand(s) > 0.35) {
          const note = c[Math.floor(rand(s + 7) * c.length)] + 12;
          synth(t, note, sd * 1.5, 0.06, "triangle", 3000);
        }
      },
    },
    // Rest tune (the same for every style): slow, no drums. Soft held chords,
    // a low note under each, and a gentle melody that moves mostly by step.
    // Eight bars in C major: C, A minor, F, G, C, E minor, F, G (with a suspension).
    rest: {
      bpm: 66,
      chords: [[60, 64, 67], [57, 60, 64], [57, 60, 65], [55, 59, 62], [60, 64, 67], [55, 59, 64], [57, 60, 65], [55, 60, 62]],
      roots: [36, 33, 29, 31, 36, 28, 29, 31],
      // Melody: [beat, note, length in beats] for each bar.
      tune: [
        [[0, 64, 2], [2, 67, 2]],   // E  G
        [[0, 69, 3], [3, 67, 1]],   // A  G
        [[0, 65, 2], [2, 64, 2]],   // F  E
        [[0, 62, 4]],               // D
        [[0, 64, 2], [2, 67, 2]],   // E  G
        [[0, 67, 2], [2, 71, 2]],   // G  B
        [[0, 72, 2], [2, 69, 2]],   // C  A
        [[0, 67, 4]],               // G
      ],
      play(s, t, sd) {
        const bar = Math.floor(s / 16) % 8, i = s % 16, barLen = sd * 16;
        if (i === 0) {
          chord(t, this.chords[bar], barLen - 0.05, 0.06, "triangle", 1400, 0.8);
          synth(t, this.roots[bar], barLen - 0.05, 0.16, "sine", 600, 0.6);
        }
        // The last bar's chord resolves halfway: G suspended, then G.
        if (bar === 7 && i === 8) synth(t, 59, sd * 8 - 0.05, 0.06, "triangle", 1400, 0.4);
        for (const [beat, note, len] of this.tune[bar]) {
          if (beat * 4 === i) synth(t, note, sd * 4 * len - 0.08, 0.11, "sine", 4000, 0.08);
        }
      },
    },
  };

  // ---------- Scheduler ----------
  // Every 25 ms, line up any notes due in the next 0.2 seconds.
  function tick() {
    const sd = 60 / style.bpm / 4;
    while (nextTime < ac.currentTime + 0.2) {
      const swing = style.swing && step % 2 === 1 ? style.swing * sd : 0;
      style.play(step, nextTime + swing, sd);
      nextTime += sd;
      step++;
    }
  }

  function setLevel(level, seconds = 0.3) {
    if (!out) return;
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.setTargetAtTime(Math.max(level, 0.0001), ac.currentTime, seconds / 3);
  }

  function play(name) {
    stop(true);
    if (!STYLES[name]) return;
    style = STYLES[name];
    step = 0;
    nextTime = ac.currentTime + 0.05;
    timer = setInterval(tick, 25);
    tick();
  }

  function stop(now) {
    if (timer) clearInterval(timer);
    timer = null;
    style = null;
    if (!now) setLevel(0, 0.4);
  }

  const playing = () => (style ? Object.keys(STYLES).find((k) => STYLES[k] === style) : null);

  window.HiitMusic = { init, play, stop, setLevel, playing, isPlaying: () => !!timer };
})();
