// Call All Friends: the box on your own Relations page and the ✅/🚫 icons next to each friend,
// and a real run (its status line during the run and at the end).
//
// The `run` shot ACTS IN THE GAME: it clicks "Call all relationships", which phones every friend
// on the page who can be called, with the call types switched on in this throwaway profile (the
// defaults). It only runs with --run; the other shot never clicks the button.
import { box, around } from '../lib/measure.mjs';
import { anonymizeCharacters } from '../lib/browser.mjs';
import { msgPattern as pattern } from '../lib/i18n.mjs';
import { cropOf, showStack, measureStack, RUN_LABELS } from '../lib/stack.mjs';

const BOX = 'div.box:has(#call-all-status-p)';
const STATUS = '#call-all-status-p';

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

    run: {
      acts: 'run',
      url: ({ charId, host }) => `https://${host}/World/Popmundo.aspx/Character/Relations/${charId}`,
      ready: '.caf-status-icon',
      async prepare({ page, lang, opt, sw, info, onRestore }) {
        page.setDefaultTimeout(30 * 60e3);
        // --part 1/2: call only that share of your friends (in id order) and leave the others out,
        // so two runs (two languages) call each friend once. The list lives in the throwaway
        // profile only, and is emptied again at the end.
        const part = opt('part');
        if (part) {
          const [n, of] = part.split('/').map(Number);
          if (!(n >= 1 && n <= of)) throw new Error(`--part ${part}: use n/m, such as 1/2`);
          const ids = [...new Set(await page.evaluate(() => [...document.querySelectorAll('td > a[href*="/World/Popmundo.aspx/Character/"]')]
            .map(a => Number(a.getAttribute('href').match(/\/Character\/(\d+)/)?.[1])).filter(Boolean)))].sort((a, b) => a - b);
          const size = Math.ceil(ids.length / of);
          const mine = ids.slice((n - 1) * size, n * size);
          const key = `call_exclude_id_${info.charId}`;
          onRestore(() => sw.evaluate(k => chrome.storage.sync.remove(k), key));
          await sw.evaluate(([k, v]) => chrome.storage.sync.set({ [k]: v }), [key, ids.filter(id => !mine.includes(id))]);
          console.log(`  ${lang}/run: calling ${mine.length} of ${ids.length} friends (part ${part})`);
          await page.reload();
          await page.waitForSelector('.caf-status-icon');
        }
        // Fake names before the click: the extension reads the names for its status line from the page.
        await anonymizeCharacters(page);
        await page.click(`${BOX} p.actionbuttons input`);
        console.log(`  ${lang}/run: Call All Friends started`);
        const has = ps => page.waitForFunction(([sel, ps]) => ps.some(p => new RegExp(p).test(document.querySelector(sel)?.textContent ?? '')), [STATUS, ps]);
        const ends = [pattern(lang, 'cafStatusSuccess'), pattern(lang, 'cafStatusNoFriends'), pattern(lang, 'cafError')];
        await has([pattern(lang, 'cafStatusCallingOne'), ...ends]);
        if (await page.locator(STATUS).evaluate((e, ps) => ps.some(p => new RegExp(p).test(e.textContent)), ends)) {
          throw new Error(`Call All Friends ended before any call: ${await page.locator(STATUS).textContent()}`);
        }
        await page.waitForTimeout(1500);
        const during = await cropOf(page, BOX);
        await has(ends);
        console.log(`  ${lang}/run: ${await page.locator(STATUS).textContent()}`);
        await page.waitForTimeout(1000);
        const end = await cropOf(page, BOX);
        await showStack(page, [during, end].map((p, i) => ({ ...p, label: RUN_LABELS[lang][i] })));
      },
      measure: ({ page }) => measureStack(page, ['during', 'end']),
    },
  },
};
