// Works out the pencil drawings ONCE, on a computer, and saves them as small files in
// drawings/. The toy then just downloads them, so phones never have to do the maths.
//
// Run it from this folder with:   node make-drawings.mjs
// To add or change a drawing, edit SPOTS below and run it again.
//
// How a drawing is made:
// 1. For each point of a zoomed-in piece of the Mandelbrot set, work out how quickly the
//    sum z = z² + c flies off ("escape time").
// 2. Find a curve where the escape time is the same all along, like a contour line on a map.
//    Near the set these curves wrap around every swirl and spiral of the fractal without ever
//    crossing themselves. (Mathematicians call them equipotential lines.)
// 3. Join the pieces of that curve into one long line, starting near the middle.
import { writeFileSync, mkdirSync } from "node:fs";

const SIZE = 2048;              // points across: higher = finer detail (and slower to work out)

// cx, cy: the centre; span: how wide a piece (smaller = more zoomed in);
// levels: which contour lines to try (higher = closer to the set). The longest one wins.
const SPOTS = [
  { name: "seahorse-valley",  cx: -0.7453,   cy: 0.1127,  span: 0.0065, maxSteps: 600,  levels: [60, 70, 80, 95] },
  { name: "seahorse-spiral",  cx: -0.743643887, cy: 0.131825904, span: 0.0025, maxSteps: 900, levels: [70, 80, 95, 110] },
  { name: "elephant-valley",  cx: 0.2850,    cy: 0.0110,  span: 0.012,  maxSteps: 600,  levels: [45, 50, 60, 70] },
  { name: "double-spiral",    cx: -0.77548,  cy: -0.13700, span: 0.0035, maxSteps: 800, levels: [60, 70, 80, 95] },
  // deeper zooms
  { name: "seahorse-tail",    cx: -0.743643887037151, cy: 0.131825904205330, span: 0.0004, maxSteps: 1500, levels: [120, 150, 180, 220] },
  { name: "double-spiral-deep", cx: -0.7747607, cy: -0.1373191, span: 0.00005, maxSteps: 2500, levels: [100, 130, 160, 200] },
  { name: "mini-spirals",     cx: -1.25066,  cy: 0.02012, span: 0.0005, maxSteps: 2000, levels: [100, 130, 160, 200] },
  { name: "curls",            cx: -0.16070135,  cy: 1.0375665, span: 0.0002, maxSteps: 2000, levels: [100, 130, 160, 200] },
];

function escapeTimes(spot) {
  const S = SIZE + 1;
  const v = new Float32Array(S * S);
  const step = spot.span / SIZE;
  for (let py = 0; py < S; py++) {
    const ci = spot.cy + (py - SIZE / 2) * step;
    for (let px = 0; px < S; px++) {
      const cr = spot.cx + (px - SIZE / 2) * step;
      let zr = 0, zi = 0, zr2 = 0, zi2 = 0, n = 0;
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

// The longest contour line at one level ("marching squares").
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
  return { pts: best, length: bestLength };
}

mkdirSync("drawings", { recursive: true });
const index = [];
for (const spot of SPOTS) {
  const t0 = Date.now();
  const v = escapeTimes(spot);
  let best = null, bestLevel = 0;
  for (const level of spot.levels) {
    const c = longestContour(v, level);
    if (!best || c.length > best.length) { best = c; bestLevel = level; }
  }
  // Start at the point nearest the middle: the pencil goes one way to the end of the line,
  // then back to the start and the other way.
  const pts = best.pts;
  let start = 0, nearest = Infinity;
  for (let k = 0; k < pts.length; k += 2) {
    const dd = (pts[k] - SIZE / 2) ** 2 + (pts[k + 1] - SIZE / 2) ** 2;
    if (dd < nearest) { nearest = dd; start = k; }
  }
  const ordered = pts.slice(start);
  const jumpAt = ordered.length / 2;
  for (let k = start; k >= 0; k -= 2) ordered.push(pts[k], pts[k + 1]);
  // Saved as whole numbers from 0 to 65535 (2 bytes each): small files, still very precise.
  const out = new Uint16Array(ordered.length);
  for (let k = 0; k < ordered.length; k++) out[k] = Math.round(ordered[k] / SIZE * 65535);
  writeFileSync(`drawings/${spot.name}.bin`, Buffer.from(out.buffer));
  index.push({ name: spot.name, file: `${spot.name}.bin`, jumpAt, length: +(best.length / SIZE).toFixed(3), level: bestLevel });
  console.log(`${spot.name}: level ${bestLevel}, ${ordered.length / 2} points, ${(out.byteLength / 1024).toFixed(0)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
writeFileSync("drawings/index.json", JSON.stringify(index, null, 2) + "\n");
