// Element boxes in page coordinates (not viewport), so they stay right when the page scrolls.

// Box of the first element matching `selector`, or null.
export async function box(page, selector) {
  return page.locator(selector).first().evaluate(e => {
    const r = e.getBoundingClientRect();
    return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
  }).catch(() => null);
}

// Smallest rectangle around all boxes, plus padding ({top, right, bottom, left} or one number).
export function around(boxes, pad = 10) {
  const p = typeof pad === 'number' ? { top: pad, right: pad, bottom: pad, left: pad } : pad;
  const list = boxes.filter(Boolean);
  const x0 = Math.max(0, Math.min(...list.map(b => b.x)) - p.left);
  const y0 = Math.max(0, Math.min(...list.map(b => b.y)) - p.top);
  const x1 = Math.max(...list.map(b => b.x + b.w)) + p.right;
  const y1 = Math.max(...list.map(b => b.y + b.h)) + p.bottom;
  return { x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0) };
}

// Express each target box relative to the clip's top-left corner.
export function relativeTo(clip, targets) {
  return Object.fromEntries(Object.entries(targets).filter(([, b]) => b)
    .map(([k, b]) => [k, { x: b.x - clip.x, y: b.y - clip.y, w: b.w, h: b.h }]));
}
