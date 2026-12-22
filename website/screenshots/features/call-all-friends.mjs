// Call All Friends: the box on your own Relations page and the ✅/🚫 icons next to each friend.
// This module never clicks the "Call all relationships" button.
import { box, around } from '../lib/measure.mjs';

export default {
  shots: {
    relations: {
      // Page to open. `ctx` has { charId, host } in live mode.
      url: ({ charId, host }) => `https://${host}/World/Popmundo.aspx/Character/Relations/${charId}`,
      mock: { charId: '1234', fixture: 'relations.html' },
      ready: '.caf-status-icon',
      notReady: 'Panel not found. Is the character id right, and is Call All Friends enabled?',

      async prepare({ page, live, opt, flag, onRestore }) {
        // Keep only the first N friend rows so the shot stays short (default 5, --rows <n>).
        const keep = parseInt(opt('rows', '5'), 10);
        await page.evaluate(n => {
          [...document.querySelectorAll('.caf-status-icon')].map(i => i.closest('tr')).slice(n)
            .forEach(r => { if (r) r.style.display = 'none'; });
        }, keep);

        // Show one friend as excluded. In live mode the click is saved to the extension's
        // storage, so it is clicked again afterwards to put it back.
        const icons = page.locator('.caf-status-icon');
        const exIdx = Math.min(3, Math.min(await icons.count(), keep) - 1);
        if (!live || !flag('no-excluded')) {
          await icons.nth(exIdx).click();
          await page.waitForTimeout(500);
          if (live) onRestore(async () => { await icons.nth(exIdx).click(); await page.waitForTimeout(500); });
        }
        return { exIdx };
      },

      async measure({ page }, { exIdx }) {
        const targets = {
          icons: await box(page, '.caf-status-icon'),
          excluded: await box(page, `.caf-status-icon >> nth=${exIdx}`),
          panel: await box(page, 'div.box:has(#call-all-status-p)'),
          button: await box(page, 'div.box:has(#call-all-status-p) p.actionbuttons input'),
          table: await page.locator('.caf-status-icon').first().evaluate(e => {
            const r = e.closest('table').getBoundingClientRect();
            return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
          }),
        };
        // Relations table + the Call All box. Tight side padding keeps the game page edge out.
        const clip = around([targets.table, targets.panel], { top: 34, right: 10, bottom: 10, left: 10 });
        return { clip, targets };
      },
    },
  },
};
