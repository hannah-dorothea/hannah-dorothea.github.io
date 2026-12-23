// Works out the pencil drawings ONCE, on a computer, and saves them as small files in
// drawings/. The toy then just downloads them, so phones never have to do the maths.
//
// Run it from this folder with:   node make-drawings.mjs
// To add or change a drawing, edit FAMILIES below and run it again.
//
// Two ways of making a drawing:
//
// A. Contour lines (Mandelbrot and Julia sets)
//    1. For each point of a piece of the set, work out how quickly the sum z = z² + c flies
//       off ("escape time").
//    2. Find a curve where the escape time is the same all along, like a contour line on a map.
//       Near the set these curves wrap around every swirl and spiral without ever crossing
//       themselves. (Mathematicians call them equipotential lines.)
//
// B. Turtle drawings (Koch, dragon, Sierpiński and space-filling curves)
//    A "turtle" walks forwards and turns, following a list of instructions. Each round, every
//    instruction is replaced by a longer list (the rules below), so the path gets more and more
//    detailed. F and G mean "step forwards", + and − mean "turn"; other letters are placeholders.
//    (These rule systems are called L-systems.)
//
// Either way, the pencil starts at the point nearest the middle, goes one way to the end of the
// line, then back to the start and the other way.
import { writeFileSync, mkdirSync, rmSync } from "node:fs";

const SIZE = 2048;              // points across, for contour lines: higher = finer detail

const FAMILIES = [
  {
    id: "mandelbrot", name: "Mandelbrot set",
    about: "Take a number c, start z at 0, and keep doing z² + c. The Mandelbrot set is every c where z stays small forever, instead of growing without end. Its edge has endless detail: spirals, seahorses and tiny copies of the whole set. It's named after Benoit Mandelbrot, who explored it with computers around 1980.",
    drawings: [
      // cx, cy: the centre; span: how wide a piece (smaller = more zoomed in);
      // levels: which contour lines to try (higher = closer to the set). The longest one wins.
      { name: "seahorse-valley",  cx: -0.7453,   cy: 0.1127,  span: 0.0065, maxSteps: 600,  levels: [60, 70, 80, 95] },
      { name: "seahorse-spiral",  cx: -0.743643887, cy: 0.131825904, span: 0.0025, maxSteps: 900, levels: [70, 80, 95, 110] },
      { name: "elephant-valley",  cx: 0.2850,    cy: 0.0110,  span: 0.012,  maxSteps: 600,  levels: [45, 50, 60, 70] },
      { name: "double-spiral",    cx: -0.77548,  cy: -0.13700, span: 0.0035, maxSteps: 800, levels: [60, 70, 80, 95] },
      { name: "seahorse-tail",    cx: -0.743643887037151, cy: 0.131825904205330, span: 0.0004, maxSteps: 1500, levels: [120, 150, 180, 220] },
      { name: "double-spiral-deep", cx: -0.7747607, cy: -0.1373191, span: 0.00005, maxSteps: 2500, levels: [100, 130, 160, 200] },
      { name: "mini-spirals",     cx: -1.25066,  cy: 0.02012, span: 0.0005, maxSteps: 2000, levels: [100, 130, 160, 200] },
      { name: "curls",            cx: -0.16070135,  cy: 1.0375665, span: 0.0002, maxSteps: 2000, levels: [100, 130, 160, 200] },
    ],
  },
  {
    id: "julia", whole: true, name: "Julia sets",
    about: "Cousins of the Mandelbrot set: the same sum, z² + c, but now c stays fixed and the starting point changes. Every c gives a different shape, from rabbits to dragons. Gaston Julia studied them in 1918, long before computers could draw them.",
    drawings: [
      // julia: the fixed number c (real, imaginary)
      { name: "rabbit",  julia: [-0.123, 0.745],  cx: 0, cy: 0, span: 3.0, maxSteps: 400, levels: [12, 16, 20, 25] },
      { name: "dragon",  julia: [-0.8, 0.156],    cx: 0, cy: 0, span: 3.4, maxSteps: 400, levels: [10, 14, 18, 22] },
      { name: "spiral",  julia: [0.285, 0.01],    cx: 0, cy: 0, span: 2.8, maxSteps: 400, levels: [12, 16, 20, 25] },
    ],
  },
  {
    id: "koch", whole: true, name: "Koch snowflake",
    about: "Start with a triangle. Bump a smaller triangle out of the middle of every edge, then do it again and again, forever. The edge grows infinitely long, yet the snowflake never gets any bigger. Helge von Koch described it in 1904.",
    drawings: [
      { name: "snowflake", axiom: "F--F--F", rules: { F: "F+F--F+F" }, angle: 60, rounds: 5 },
      { name: "edge",      axiom: "F",       rules: { F: "F+F--F+F" }, angle: 60, rounds: 6 },
    ],
  },
  {
    id: "dragon", whole: true, name: "Dragon curves",
    about: "Fold a strip of paper in half again and again, then open every fold to a right angle: the paper traces a dragon. It never crosses itself, and copies of it fit together perfectly, like tiles.",
    drawings: [
      { name: "heighway-dragon", axiom: "FX", rules: { X: "X+YF+", Y: "-FX-Y" }, angle: 90, rounds: 11 },
      { name: "levy-c-curve",    axiom: "F",  rules: { F: "+F--F+" },           angle: 45, rounds: 12 },
    ],
  },
  {
    id: "sierpinski", whole: true, name: "Sierpiński triangle",
    about: "Cut a triangle from the middle of a triangle, then from the middle of every smaller triangle, forever. The pencil follows one unbroken zigzag line that ends up tracing the same shape. Wacław Sierpiński described it in 1915.",
    drawings: [
      { name: "arrowhead",     axiom: "A", rules: { A: "B-A-B", B: "A+B+A" }, angle: 60, rounds: 7 },
      { name: "square-curve",  axiom: "F+XF+F+XF", rules: { X: "XF-F+F-XF+F+XF-F+F-X" }, angle: 90, rounds: 4 },
    ],
  },
  {
    id: "space-filling", whole: true, name: "Space-filling curves",
    about: "A single line that bends back and forth so cleverly that, if you kept going forever, it would pass through every point of a square. Giuseppe Peano found the first one in 1890, and David Hilbert a simpler one a year later.",
    drawings: [
      { name: "hilbert", axiom: "A", rules: { A: "+BF-AFA-FB+", B: "-AF+BFB+FA-" }, angle: 90, rounds: 5 },
      { name: "peano",   axiom: "X", rules: { X: "XFYFX+F+YFXFY-F-XFYFX", Y: "YFXFY-F-XFYFX+F+YFXFY" }, angle: 90, rounds: 3 },
      { name: "moore",   axiom: "LFL+F+LFL", rules: { L: "-RF+LFL+FR-", R: "+LF-RFR-FL+" }, angle: 90, rounds: 4 },
    ],
  },
];

// ---- A. Contour lines ----
function escapeTimes(spot) {
  const S = SIZE + 1;
  const v = new Float32Array(S * S);
  const step = spot.span / SIZE;
  const julia = spot.julia;
  for (let py = 0; py < S; py++) {
    const y = spot.cy + (py - SIZE / 2) * step;
    for (let px = 0; px < S; px++) {
      const x = spot.cx + (px - SIZE / 2) * step;
      // Mandelbrot: start at 0, c is the point. Julia: start at the point, c is fixed.
      const cr = julia ? julia[0] : x, ci = julia ? julia[1] : y;
      let zr = julia ? x : 0, zi = julia ? y : 0, zr2 = zr * zr, zi2 = zi * zi, n = 0;
      while (n < spot.maxSteps && zr2 + zi2 < 256) {
        zi = 2 * zr * zi + ci;
        zr = zr2 - zi2 + cr;
        zr2 = zr * zr; zi2 = zi * zi;
        n++;
      }
      v[py * S + px] = n === spot.maxSteps ? 1e9 : n + 1 - Math.log2(Math.log2(zr2 + zi2) / 2);
    }
  }
  return v;
}

// The longest contour line at one level ("marching squares"), as points from 0 to 1.
function longestContour(v, level) {
  const S = SIZE + 1, E = S * S * 2;
  const ex = new Float32Array(E), ey = new Float32Array(E);
  const link1 = new Int32Array(E).fill(-1), link2 = new Int32Array(E).fill(-1);
  const across = (x, y) => (y * S + x) * 2;              // the edge from (x,y) to (x+1,y)
  const down = (x, y) => (y * S + x) * 2 + 1;            // the edge from (x,y) to (x,y+1)
  const crossing = (idx, x0, y0, va, x1, y1, vb) => {
    const t = Math.min(1, Math.max(0, (level - va) / (vb - va)));
    ex[idx] = x0 + (x1 - x0) * t; ey[idx] = y0 + (y1 - y0) * t;
  };
  const join = (a, b) => {
    if (link1[a] === -1) link1[a] = b; else link2[a] = b;
    if (link1[b] === -1) link1[b] = a; else link2[b] = a;
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const a = v[y * S + x], b = v[y * S + x + 1], c = v[(y + 1) * S + x + 1], d = v[(y + 1) * S + x];
    const top = across(x, y), right = down(x + 1, y), bottom = across(x, y + 1), left = down(x, y);
    const hits = [];
    if ((a >= level) !== (b >= level)) { crossing(top, x, y, a, x + 1, y, b); hits.push(top); }
    if ((b >= level) !== (c >= level)) { crossing(right, x + 1, y, b, x + 1, y + 1, c); hits.push(right); }
    if ((d >= level) !== (c >= level)) { crossing(bottom, x, y + 1, d, x + 1, y + 1, c); hits.push(bottom); }
    if ((a >= level) !== (d >= level)) { crossing(left, x, y, a, x, y + 1, d); hits.push(left); }
    if (hits.length === 2) join(hits[0], hits[1]);
    else if (hits.length === 4) { join(hits[0], hits[1]); join(hits[2], hits[3]); }   // a saddle: pick one way
  }
  const used = new Uint8Array(E);
  let best = [], bestLength = 0;
  for (let i = 0; i < E; i++) {
    if (link1[i] === -1 || used[i]) continue;
    let first = i, prev = -1;                              // walk back to one end (or once round a loop)
    while (true) {
      const n = link1[first] !== prev ? link1[first] : link2[first];
      if (n === -1 || n === i) break;
      prev = first; first = n;
    }
    const pts = [];
    let cur = first, length = 0;
    prev = -1;
    while (cur !== -1 && !used[cur]) {                     // then walk forwards, collecting points
      used[cur] = 1;
      if (pts.length) length += Math.hypot(ex[cur] - pts[pts.length - 2], ey[cur] - pts[pts.length - 1]);
      pts.push(ex[cur], ey[cur]);
      const n = link1[cur] !== prev ? link1[cur] : link2[cur];
      prev = cur; cur = n;
    }
    if (length > bestLength) { bestLength = length; best = pts; }
  }
  return { pts: best.map(p => p / SIZE), level };
}

function contourDrawing(spot) {
  const v = escapeTimes(spot);
  let best = null;
  for (const level of spot.levels) {
    const c = longestContour(v, level);
    if (!best || lineLength(c.pts) > lineLength(best.pts)) best = c;
  }
  return best;
}

// ---- B. Turtle drawings ----
function turtleDrawing(d) {
  let path = d.axiom;
  for (let r = 0; r < d.rounds; r++) path = [...path].map(ch => d.rules[ch] ?? ch).join("");
  const turn = d.angle * Math.PI / 180;
  let x = 0, y = 0, heading = 0;
  const pts = [x, y];
  for (const ch of path) {
    if (ch === "+") heading += turn;
    else if (ch === "-") heading -= turn;
    else if ("FGAB".includes(ch)) {                       // step forwards
      x += Math.cos(heading); y += Math.sin(heading);
      pts.push(x, y);
    }
  }
  // fit it into the picture, keeping its shape, with a small margin
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let k = 0; k < pts.length; k += 2) {
    minX = Math.min(minX, pts[k]); maxX = Math.max(maxX, pts[k]);
    minY = Math.min(minY, pts[k + 1]); maxY = Math.max(maxY, pts[k + 1]);
  }
  const scale = 0.9 / Math.max(maxX - minX, maxY - minY);
  const offX = (1 - (maxX - minX) * scale) / 2, offY = (1 - (maxY - minY) * scale) / 2;
  for (let k = 0; k < pts.length; k += 2) {
    pts[k] = offX + (pts[k] - minX) * scale;
    pts[k + 1] = offY + (pts[k + 1] - minY) * scale;
  }
  return { pts, level: null };
}

// ---- Saving ----
function lineLength(pts) {
  let length = 0;
  for (let k = 2; k < pts.length; k += 2) length += Math.hypot(pts[k] - pts[k - 2], pts[k + 1] - pts[k - 1]);
  return length;
}

rmSync("drawings", { recursive: true, force: true });
mkdirSync("drawings", { recursive: true });
const index = [];
for (const family of FAMILIES) {
  // whole: a whole shape, drawn small enough to fit on the screen (not a close-up of an edge)
  const entry = { id: family.id, name: family.name, about: family.about, whole: !!family.whole, drawings: [] };
  for (const d of family.drawings) {
    const t0 = Date.now();
    const { pts, level } = d.axiom ? turtleDrawing(d) : contourDrawing(d);
    // start at the point nearest the middle; one way to the end, then back and the other way
    let start = 0, nearest = Infinity;
    for (let k = 0; k < pts.length; k += 2) {
      const dd = (pts[k] - 0.5) ** 2 + (pts[k + 1] - 0.5) ** 2;
      if (dd < nearest) { nearest = dd; start = k; }
    }
    const ordered = pts.slice(start);
    const jumpAt = ordered.length / 2;
    for (let k = start; k >= 0; k -= 2) ordered.push(pts[k], pts[k + 1]);
    // saved as whole numbers from 0 to 65535 (2 bytes each): small files, still very precise
    const out = new Uint16Array(ordered.length);
    for (let k = 0; k < ordered.length; k++) out[k] = Math.round(Math.min(1, Math.max(0, ordered[k])) * 65535);
    const file = `${family.id}-${d.name}.bin`;
    writeFileSync(`drawings/${file}`, Buffer.from(out.buffer));
    entry.drawings.push({ name: d.name, file, jumpAt, length: +lineLength(pts).toFixed(3) });
    console.log(`${file}: ${level ? "level " + level + ", " : ""}${ordered.length / 2} points, ` +
                `${(out.byteLength / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
  index.push(entry);
}
writeFileSync("drawings/index.json", JSON.stringify(index, null, 2) + "\n");
