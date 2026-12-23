// Autograph Collector: the Collect Autographs box on your Items page, and its log during a
// short real run.
//
// The `run` shot ACTS IN THE GAME: it clicks Start, so the collector moves your character to the
// locales of famous characters in your city and uses your autograph books on them. It stops
// (by leaving the page) once the log shows a waiting line, or after --entries log lines
// (default 10), or after --minutes (default 8). It only runs with --run.
//
// The log shows names (and ids) of other characters as plain text: every one of them is
// replaced with a made-up name before the picture.
import { box, around } from '../lib/measure.mjs';
import { gameUrl } from '../lib/game-page.mjs';
import { msg } from '../lib/i18n.mjs';
import { LANGS, REPO } from '../lib/config.mjs';
import fs from 'fs';
import path from 'path';

const BOX = '#autograph-box';

// The book's name as your inventory shows it, in each game language (--book overrides it). The
// extension's default, "Autograph book", does not match the English game's "Autograph Book".
const BOOK = { en: 'Autograph Book', pt_BR: 'Livro de autógrafos', tr: '' };

const FAKES = ['Ava Sterling', 'Marco Delgado', 'Yuki Tanaka', 'Lena Fischer', 'Tom Becker', 'Nora Quinn',
  'Felix Moreau', 'Iris Novak', 'Ruben Costa', 'Mia Laurent'];

// The collector's log messages that have placeholders: the text around them, the placeholder
// names, and a regular expression with one group per placeholder.
function logPatterns(lang) {
  const all = JSON.parse(fs.readFileSync(path.join(REPO, '_locales', LANGS[lang].locale, 'messages.json'), 'utf8'));
  return Object.entries(all).filter(([k, v]) => k.startsWith('ggf') && /\$[A-Z]+\$/.test(v.message)).map(([, v]) => {
    const parts = v.message.split(/\$[A-Z]+\$/);
    const names = [...v.message.matchAll(/\$([A-Z]+)\$/g)].map(m => m[1]);
    const re = `^${parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`;
    return { parts, names, re };
  });
}

// Replace every name, character id and book id in the log with made-up ones (the same name
// for the same character).
async function scrubLog(page, lang) {
  await page.evaluate(({ patterns, fakes }) => {
    const map = new Map();
    const fake = real => { if (!map.has(real)) map.set(real, fakes[map.size % fakes.length]); return map.get(real); };
    const sub = (name, value) => name === 'NAME' ? fake(value) : name === 'ID' || name === 'BOOKID' ? '1234567' : value;
    document.querySelectorAll('#autograph-logs tbody tr td:nth-child(3)').forEach(td => {
      const html = td.innerHTML.trim();
      const hit = patterns.map(p => ({ p, m: html.match(new RegExp(p.re)) })).find(x => x.m);
      if (hit) td.innerHTML = hit.p.parts.map((part, j) => j < hit.p.names.length ? part + sub(hit.p.names[j], hit.m[j + 1]) : part).join('');
    });
  }, { patterns: logPatterns(lang), fakes: FAKES });
}

const itemsUrl = ({ host, charId }) => gameUrl(host, `Character/Items/${charId}`);

// Set the book name, then load the page again so the box finds the books. If it finds none, use
// the name of the item on the page that looks like an autograph book in this game language.
async function useBookName({ page, sw, lang, opt }) {
  const set = async name => {
    await sw.evaluate(n => chrome.storage.sync.set({ autograph_book_name: n }), name);
    await page.reload();
    await page.waitForSelector(`${BOX} #autograph-logs tbody tr`);
    return !(await page.locator('#start-collection[disabled]').count());
  };
  if (await set(opt('book', BOOK[lang]) ?? '')) return;
  const found = await page.evaluate(() => [...document.querySelectorAll('#checkedlist a[href*="ItemDetails"]')]
    .map(a => a.textContent.trim()).find(t => /autograph|autógraf|imza|İmza/i.test(t)));
  if (!found || !(await set(found))) throw new Error('The box found no autograph books: give their name with --book "<name>"');
  console.log(`  ${lang}: autograph book name on this page: ${found}`);
}

export default {
  shots: {
    box: {
      url: itemsUrl,
      ready: BOX,
      notReady: 'No Collect Autographs box on your Items page.',
      async prepare(ctx) {
        await useBookName(ctx);
      },
      async measure({ page }) {
        return {
          clip: around([await box(page, BOX)], 10),
          targets: {
            counter: await box(page, '#autograph-counter'),
            start: await box(page, '#start-collection'),
            clear: await box(page, '#clear-blocked-chars'),
            log: await box(page, '#autograph-logs'),
          },
        };
      },
    },

    run: {
      acts: 'run',
      url: itemsUrl,
      ready: BOX,
      async prepare(ctx) {
        const { page, lang, opt } = ctx;
        await useBookName(ctx);
        const entries = parseInt(opt('entries', '10'), 10);
        const minutes = parseFloat(opt('minutes', '8'));
        await page.click('#start-collection');
        console.log(`  ${lang}/run: Autograph Collector started`);
        await page.waitForFunction(n => document.querySelector('#timer-message')?.textContent.trim()
          || document.querySelectorAll('#autograph-logs tbody tr').length >= n, entries, { timeout: minutes * 60e3, polling: 1000 })
          .catch(() => console.log(`  ${lang}/run: no waiting line after ${minutes} min, taking the picture anyway`));
        await page.waitForTimeout(1500);
        // Freeze the box: copy it, then stop the collector by leaving the page.
        const html = await page.locator(BOX).evaluate(b => b.outerHTML);
        const url = page.url();
        await page.goto(url);
        console.log(`  ${lang}/run: stopped (page reloaded)`);
        await page.waitForSelector(BOX);
        await page.locator(BOX).evaluate((b, h) => { b.outerHTML = h; }, html);
        await scrubLog(page, lang);
        // The picture is about the log: keep the waiting line and the last lines.
        await page.evaluate(() => {
          const rows = [...document.querySelectorAll('#autograph-logs tbody tr')];
          rows.slice(0, Math.max(0, rows.length - 8)).forEach(r => { r.style.display = 'none'; });
        });
      },
      async measure({ page }) {
        const waiting = await box(page, '#timer-message');
        const log = await box(page, '#autograph-logs');
        const start = await box(page, '#start-collection');
        const hasWait = await page.locator('#timer-message').evaluate(e => !!e.textContent.trim());
        return {
          clip: around([start, log], { top: 10, right: 10, bottom: 10, left: 10 }),
          targets: { log, ...(hasWait ? { waiting } : {}) },
        };
      },
    },
  },
};
