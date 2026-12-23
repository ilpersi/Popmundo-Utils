// A shot of the extension's options page, opened in a throwaway browser profile (nothing is
// saved for real, and no game page is involved).
//
//   optionsShot({
//     tab: 'tab-misc',                      // sidebar tab to open (data-tab value)
//     targets: { name: selector | [selectors] | async page => box },  // [..] = box around all
//     clip: ['card'],                       // target names (or selectors) the picture shows
//     setup: async page => {},              // optional: put the page in the state to show
//   })
import { box, around } from './measure.mjs';

async function measureTarget(page, t) {
  if (typeof t === 'function') return t(page);
  if (Array.isArray(t)) return around((await Promise.all(t.map(s => box(page, s)))), 0);
  return box(page, t);
}

const asBox = c => c && { x: c.x, y: c.y, w: c.width, h: c.height };

export function optionsShot({ tab, viewport = { width: 1100, height: 700 }, showDeveloper = false,
  setup, targets, clip, pad = 12, fullPage = true }) {
  return {
    extensionPage: 'options/options.html',
    ready: '.pm-sidebar .pm-nav__item',
    fullPage,

    async prepare({ page }) {
      await page.setViewportSize(viewport);
      // An unpacked extension shows a Developer tab; a normal install does not.
      if (!showDeveloper) await page.addStyleTag({ content: '#nav-developer{display:none !important}' });
      if (tab) {
        await page.click(`[data-tab="${tab}"]`);
        await page.locator(`#${tab}`).waitFor({ state: 'visible' });
      }
      await setup?.(page);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      return {};
    },

    async measure({ page }) {
      const found = {};
      for (const [name, t] of Object.entries(targets)) {
        const raw = await measureTarget(page, t);
        // around() returns {x, y, width, height}; box() returns {x, y, w, h}.
        found[name] = raw && 'width' in raw ? asBox(raw) : raw;
        if (!found[name]) throw new Error(`Target "${name}" not found on the options page`);
      }
      const clipBoxes = await Promise.all(clip.map(async c => found[c] ?? box(page, c)));
      return { clip: around(clipBoxes, pad), targets: found };
    },
  };
}
