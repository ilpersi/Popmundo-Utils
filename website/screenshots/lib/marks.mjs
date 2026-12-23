// Outlines and numbered badges drawn over a screenshot in the infographic page.
//
// `placeMarks` runs inside the page (annotate.mjs embeds it with toString()), so it must not use
// anything from this module's scope. It reads window.MARKS:
//   { W, H, side, r, stroke, radius, maxGap, fontSize, accent, ink, targets: [{x, y, w, h, side?}] }
// where targets are the outline boxes in CSS px of the screenshot, and `side` (left|right|top|bottom)
// optionally forces the badge to that side of its target.
//
// Each badge goes to the calmest spot near its target: it tries every point up to `maxGap` away
// (the margin around the screenshot included) and scores how much text, border or icon the badge
// and its leader line would cover, plus distance. It never covers another target or badge.
// When done it sets <body data-ready>, or <body data-error> with the reason.

export const ACCENT = '#ff9f1c'; // neutral "look here" orange
export const INK = '#1d2529';

export function placeMarks() {
  const L = window.MARKS, img = document.getElementById('shot');
  const go = () => {
    const k = img.naturalWidth / L.W;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height).data;
    const BG = 238; // the card colour, for the margin outside the screenshot
    const lum = (x, y) => {
      const ix = Math.round(x * k), iy = Math.round(y * k);
      if (ix < 0 || iy < 0 || ix >= c.width || iy >= c.height) return BG;
      const o = (iy * c.width + ix) * 4;
      return 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    };
    const std = vals => { const m = vals.reduce((a, b) => a + b, 0) / vals.length; return Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length); };
    // Share of "ink" (text, borders, icons) in a set of samples: pixels far from the most common shade.
    const ink = vals => {
      const bins = new Array(32).fill(0); vals.forEach(v => bins[Math.min(31, v >> 3)]++);
      const bg = bins.indexOf(Math.max(...bins)) * 8 + 4;
      return vals.filter(v => Math.abs(v - bg) > 28).length / vals.length;
    };
    const hits = (a, b, m = 0) => a.x - m < b.x + b.w && a.x + a.w + m > b.x && a.y - m < b.y + b.h && a.y + a.h + m > b.y;
    const nearest = (p, b) => ({ x: Math.max(b.x, Math.min(p.x, b.x + b.w)), y: Math.max(b.y, Math.min(p.y, b.y + b.h)) });
    const segHitsBox = (p, q, b) => { for (let t = 0; t <= 1; t += 0.02) { const x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t; if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return true; } return false; };
    const onSide = (t, x, y) => ({
      left: x + r <= t.x, right: x - r >= t.x + t.w, top: y + r <= t.y, bottom: y - r >= t.y + t.h,
    })[t.side] ?? true;
    const r = L.r, placed = [];
    L.targets.forEach((t, i) => {
      let best = null;
      const minX = Math.max(-L.side + r, t.x - L.maxGap - r), maxX = Math.min(L.W + L.side - r, t.x + t.w + L.maxGap + r);
      const minY = Math.max(r - 18, t.y - L.maxGap - r), maxY = Math.min(L.H + 18 - r, t.y + t.h + L.maxGap + r);
      for (let x = minX; x <= maxX; x += 1.5) for (let y = minY; y <= maxY; y += 1.5) {
        if (!onSide(t, x, y)) continue;
        const n = nearest({ x, y }, t);
        const gap = Math.hypot(x - n.x, y - n.y) - r;
        if (gap < L.stroke + 1 || gap > L.maxGap) continue;
        const sq = { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
        if (L.targets.some(o => hits(sq, o, 2))) continue;
        if (placed.some(o => Math.hypot(o.x - x, o.y - y) < 2 * r + 4 || (o.leader && segHitsBox(o.leader[0], o.leader[1], sq)))) continue;
        const vals = [];
        const R = r + 2; // a little halo: the badge should not touch text either
        for (let a = x - R; a <= x + R; a += 0.75) for (let b = y - R; b <= y + R; b += 0.75) if ((a - x) ** 2 + (b - y) ** 2 <= R * R) vals.push(lum(a, b));
        let score = -ink(vals) * 150 - std(vals) * 0.3 - gap * 0.25;
        let leader = null;
        if (gap > 5) {
          const d = Math.hypot(n.x - x, n.y - y), s = { x: x + (n.x - x) * r / d, y: y + (n.y - y) * r / d };
          if (L.targets.some((o, j) => j !== i && segHitsBox(s, n, o))) continue;
          const lv = [];
          const nx = -(n.y - s.y) / d, ny = (n.x - s.x) / d; // sample a band as wide as the line
          for (let q = 0; q <= 1; q += 0.03) for (const w of [-1.5, 0, 1.5]) lv.push(lum(s.x + (n.x - s.x) * q + nx * w, s.y + (n.y - s.y) * q + ny * w));
          score -= ink(lv) * 90 + 3;
          leader = [s, n];
        }
        if (!best || score > best.score) best = { x, y, score, leader };
      }
      if (!best) throw new Error(`No room for badge ${i + 1}${t.side ? ` on its ${t.side} side` : ''}`);
      placed.push(best);
    });

    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', L.W + 2 * L.side); svg.setAttribute('height', L.H + 2 * L.side);
    svg.style.cssText = `position:absolute;left:${-L.side}px;top:${-L.side}px;overflow:visible`;
    const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const a in attrs) e.setAttribute(a, attrs[a]); parent.appendChild(e); return e; };
    const root = el('g', { transform: `translate(${L.side},${L.side})` }, svg);
    const HAIR = 'rgba(29,37,41,.55)'; // dark hairline under the orange, for contrast on light and dark pages
    L.targets.forEach(t => {
      el('rect', { x: t.x, y: t.y, width: t.w, height: t.h, rx: L.radius, fill: 'none', stroke: HAIR, 'stroke-width': L.stroke + 1.6 }, root);
      el('rect', { x: t.x, y: t.y, width: t.w, height: t.h, rx: L.radius, fill: 'none', stroke: L.accent, 'stroke-width': L.stroke }, root);
    });
    placed.forEach((b, i) => {
      if (b.leader) {
        const [s, n] = b.leader;
        el('line', { x1: s.x, y1: s.y, x2: n.x, y2: n.y, stroke: HAIR, 'stroke-width': L.stroke + 1.6, 'stroke-linecap': 'round' }, root);
        el('line', { x1: s.x, y1: s.y, x2: n.x, y2: n.y, stroke: L.accent, 'stroke-width': L.stroke, 'stroke-linecap': 'round' }, root);
      }
      el('circle', { cx: b.x, cy: b.y, r, fill: L.accent, stroke: L.ink, 'stroke-width': L.stroke * 0.6 }, root);
      el('text', { x: b.x, y: b.y + L.fontSize * 0.36, 'text-anchor': 'middle', 'font-size': L.fontSize, 'font-weight': 'bold', fill: L.ink, 'font-family': 'Lucida Grande, Verdana, sans-serif' }, root).textContent = i + 1;
    });
    img.parentNode.appendChild(svg);
    document.body.dataset.ready = '1';
  };
  const run = () => { try { go(); } catch (e) { document.body.dataset.error = e.message; } };
  if (img.complete) run(); else img.addEventListener('load', run);
}
