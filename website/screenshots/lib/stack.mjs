// Pictures of one element at different moments (for example a status line during a run and at
// the end), stacked with a label above each, as one page to screenshot.
import { around } from './measure.mjs';

// A picture of `selector` as it is now.
export async function cropOf(page, selector, pad = 6) {
  await page.locator(selector).first().scrollIntoViewIfNeeded();
  const clip = await page.locator(selector).first().evaluate((e, p) => {
    const r = e.getBoundingClientRect();
    return { x: r.x - p, y: r.y - p, width: r.width + 2 * p, height: r.height + 2 * p };
  }, pad);
  return { png: await page.screenshot({ clip }), w: clip.width, h: clip.height };
}

// Replace the page with the pictures, one under the other: parts = [{ label, png, w, h }].
export async function showStack(page, parts) {
  await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#d4d4d4;font:bold 13px Verdana,sans-serif;color:#333">
    ${parts.map(p => `<section style="padding:10px 10px 4px;width:max-content">
      <div style="margin:0 0 6px 2px">${p.label}</div>
      <img src="data:image/png;base64,${p.png.toString('base64')}" style="display:block;width:${p.w}px;height:${p.h}px;border-radius:6px;box-shadow:0 0 0 1px #b5b5b5"></section>`).join('')}
  </body></html>`);
  await page.waitForFunction(() => [...document.images].every(i => i.complete));
}

// The clip around the stack, and one target per picture, named by `keys`.
export async function measureStack(page, keys) {
  const panels = await page.evaluate(() => [...document.querySelectorAll('section img')].map(i => {
    const r = i.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };
  }));
  const all = await page.evaluate(() => {
    const s = [...document.querySelectorAll('section')].map(e => e.getBoundingClientRect());
    return { x: 0, y: 0, w: Math.max(...s.map(r => r.right)), h: Math.max(...s.map(r => r.bottom)) };
  });
  return { clip: around([all], 0), targets: Object.fromEntries(keys.map((k, i) => [k, panels[i]])) };
}

// The labels of a during/end pair, in each docs language.
export const RUN_LABELS = {
  en: ['During the run', 'At the end'],
  pt_BR: ['Durante a execução', 'No final'],
  tr: ['Çalışırken', 'Sonunda'],
};
