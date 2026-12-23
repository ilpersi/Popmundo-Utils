// Mass Interact: the box on the Characters present page of your current locale, a real run (its
// status line during the run and at the end), and the interaction buttons on the options tab.
//
// The `run` shot ACTS IN THE GAME: it clicks Mass Interact, which interacts with every character
// present, with the interactions switched on in this throwaway profile (the defaults: Greet,
// Smile, Talk to). It only runs with --run, so a plain capture never acts.
import { optionsShot } from '../lib/options-shot.mjs';
import { box, around } from '../lib/measure.mjs';
import { anonymizeCharacters } from '../lib/browser.mjs';
import { ownIds, gameUrl } from '../lib/game-page.mjs';
import { msgPattern as pattern } from '../lib/i18n.mjs';
import { cropOf, showStack, measureStack, RUN_LABELS } from '../lib/stack.mjs';

const GROUP = n => `#tab-mass-interact .pm-chip-section >> nth=${n}`;
const BOX = '#ppm-content div.box:has(#mass-interact-status-p)';
const STATUS = '#mass-interact-status-p';
const ROW = 'tr[id*="repCharactersPresent"][id*="trCharacterRow"]';

const presentUrl = async ({ host }, page) => gameUrl(host, `Locale/CharactersPresent/${(await ownIds(page, host)).locale}`);

export default {
  shots: {
    box: {
      url: presentUrl,
      ready: '.mi-status-icon',
      notReady: 'No Mass Interact box or no ✅ icons. Is anyone you can interact with present in your locale?',
      async prepare({ page, opt, sw, info, onRestore }) {
        const keep = parseInt(opt('rows', '5'), 10);
        // Leave the second character out, to show both icons. This list lives in the throwaway
        // profile only; it is emptied again at the end.
        onRestore(() => sw.evaluate(key => chrome.storage.sync.remove(key), `mass_interact_exclude_id_${info.charId}`));
        await page.locator('.mi-status-icon').nth(1).click();
        await page.waitForFunction(() => document.querySelectorAll('.mi-status-icon')[1]?.textContent === '🚫');
        // The mouse is now over the name next to it: move away so the character pop-up closes.
        await page.mouse.move(0, 0);
        await page.waitForTimeout(800);
        await page.evaluate(() => document.querySelectorAll('[data-tippy-root]').forEach(e => { e.style.display = 'none'; }));
        await page.evaluate(({ row, keep }) => {
          const rows = [...document.querySelectorAll(row)].filter(r => r.querySelector('.mi-status-icon'));
          const table = rows[0].closest('table');
          // Keep the first rows with an icon; hide the others (and the paging of the table).
          table.querySelectorAll('tbody tr').forEach(r => { if (!rows.slice(0, keep).includes(r)) r.style.display = 'none'; });
          document.querySelectorAll('.dataTables_info, .dataTables_paginate').forEach(e => { e.style.display = 'none'; });
          // The # column only numbers the rows; without it the badges do not cover anything.
          table.querySelectorAll('tr > :first-child').forEach(c => { c.style.display = 'none'; });
        }, { row: ROW, keep });
      },
      async measure({ page }) {
        const panel = await box(page, BOX);
        const button = await box(page, `${BOX} input[type="submit"]`);
        const table = await page.locator(ROW).first().evaluate(r => {
          const t = r.closest('table').getBoundingClientRect();
          return { x: t.x + scrollX, y: t.y + scrollY, w: t.width, h: t.height };
        });
        const icon = text => page.evaluate(t => {
          const r = [...document.querySelectorAll('.mi-status-icon')].find(i => i.textContent === t).getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        }, text);
        return { clip: around([panel, table], 10), targets: { button, included: await icon('✅'), excluded: await icon('🚫') } };
      },
    },

    run: {
      acts: 'run',
      url: presentUrl,
      ready: '.mi-status-icon',
      async prepare({ page, lang }) {
        page.setDefaultTimeout(30 * 60e3);
        // Fake names before the click: the extension reads the names for its status line from the page.
        await anonymizeCharacters(page);
        await page.click(`${BOX} input[type="submit"]`);
        console.log(`  ${lang}/run: Mass Interact started`);
        const has = ps => page.waitForFunction(([sel, ps]) => ps.some(p => new RegExp(p).test(document.querySelector(sel)?.textContent ?? '')), [STATUS, ps]);
        const ends = [pattern(lang, 'miStatusFinalInteracted'), pattern(lang, 'miStatusNoInteraction'), pattern(lang, 'miError')];
        await has([pattern(lang, 'miStatusInteracting'), ...ends]);
        if (await page.locator(STATUS).evaluate((e, ps) => ps.some(p => new RegExp(p).test(e.textContent)), ends)) {
          throw new Error(`Mass Interact ended before any interaction: ${await page.locator(STATUS).textContent()}`);
        }
        await page.waitForTimeout(3000);
        const during = await cropOf(page, BOX);
        await page.waitForFunction(([sel, ps]) => ps.some(p => new RegExp(p).test(document.querySelector(sel)?.textContent ?? '')), [STATUS, ends]);
        console.log(`  ${lang}/run: ${await page.locator(STATUS).textContent()}`);
        await page.waitForTimeout(1000);
        const end = await cropOf(page, BOX);
        await showStack(page, [during, end].map((p, i) => ({ ...p, label: RUN_LABELS[lang][i] })));
      },
      measure: ({ page }) => measureStack(page, ['during', 'end']),
    },

    tab: optionsShot({
      tab: 'tab-mass-interact',
      targets: {
        groups: [GROUP(0), GROUP(1)],
        chip: `${GROUP(0)} >> .pm-chip.is-on`,
        actions: `${GROUP(0)} >> .pm-chip-section__actions`,
        count: `${GROUP(0)} >> .pm-chip-section__count`,
      },
      clip: ['groups'],
      pad: 16,
    }),
  },
};
