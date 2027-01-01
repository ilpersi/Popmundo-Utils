// Always on: Open Houses (City page), Jam Helper (Repertoire page) and the item timer tools
// (Items and item details pages). Nothing here acts in the game: the only click is the
// Jam Helper button, which ticks checkboxes on the page and sends nothing.
import { box, around } from '../lib/measure.mjs';
import { ownIds, gameUrl, replaceText, replaceWords, bandName, FAKE_BAND, FAKE_SONGS } from '../lib/game-page.mjs';
import { msg } from '../lib/i18n.mjs';

// The extension's own texts on these pages follow the docs language.
const housesH3 = lang => `h3.menu:has-text("${msg(lang, 'openHousesMenuTitle')}")`;
const housesTitle = lang => `#ppm-sidemenu ${housesH3(lang)}`;
const jamButton = lang => `input[type="button"][value="${msg(lang, 'jamHelperCheckButton')}"]`;

// The usable items on your Items page: rows with the game's Use or Tune button. (The extension's
// ⚡ icon is only added when the game is in English: features/item-timers.js matches the
// buttons' English titles.)
async function usableItems(page) {
  return page.evaluate(() => [...document.querySelectorAll('tr[id*="trItemGroup"]')]
    .filter(tr => tr.querySelector('input[type="image"][src*="Static/Icons/Item_Use"], input[type="image"][src*="Static/Icons/Item_Tune"]'))
    .map(tr => {
      const a = tr.querySelector('td:nth-child(2) a[href*="/ItemDetails/"]');
      return a && { id: a.getAttribute('href').match(/ItemDetails\/(\d+)/)[1], name: a.textContent.trim() };
    })
    .filter(Boolean));
}

const rowsBox = (page, ids) => page.evaluate(ids => {
  const rows = ids.map(id => document.querySelector(`tr[id*="trItemGroup"] a[href*="/ItemDetails/${id}"]`)?.closest('tr')).filter(Boolean);
  const head = rows[0]?.closest('table').querySelector('thead tr, tr:first-child');
  const rs = [head, ...rows].filter(Boolean).map(r => r.getBoundingClientRect());
  const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top));
  return { x: x + scrollX, y: y + scrollY, w: Math.max(...rs.map(r => r.right)) - x, h: Math.max(...rs.map(r => r.bottom)) - y };
}, ids);

export default {
  shots: {
    'open-houses': {
      url: async ({ host }, page) => gameUrl(host, `City/${(await ownIds(page, host)).city}`),
      ready: ({ lang }) => housesTitle(lang),
      notReady: 'No Open Houses menu. Is your character in a city that has known open houses?',
      async measure({ page, lang }) {
        const menu = await page.locator(housesTitle(lang)).evaluate(h => {
          const r = h.parentElement.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        const sideBox = await page.locator(`#ppm-sidemenu div.box:has(${housesH3(lang)})`).evaluate(b => {
          const r = b.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        // The city box down to the end of the menu that follows Open Houses ("Travel to ...").
        const next = await page.locator(housesTitle(lang)).evaluate(h => {
          const r = (h.parentElement.nextElementSibling ?? h.parentElement).getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        const clip = around([{ ...sideBox, h: next.y + next.h - sideBox.y }], 10);
        return { clip, targets: { menu } };
      },
    },

    jam: {
      url: async ({ host }, page) => gameUrl(host, `Artist/Repertoire/${(await ownIds(page, host)).artist}`),
      ready: ({ lang }) => jamButton(lang),
      notReady: 'No Jam Helper button. Is the character in a band?',
      async prepare({ page, opt, lang }) {
        await page.click(jamButton(lang));
        const band = await bandName(page);
        if (band) await replaceWords(page, [[band, FAKE_BAND]], '#ppm-content');
        await replaceText(page, 'tr[id*="repArtistRepertoire"] td:nth-child(2) a', FAKE_SONGS);
        const keep = parseInt(opt('rows', '8'), 10);
        await page.evaluate(n => [...document.querySelectorAll('tr[id*="repArtistRepertoire"]')].slice(n)
          .forEach(r => { r.style.display = 'none'; }), keep);
      },
      async measure({ page, lang }) {
        const table = await page.locator('tr[id*="repArtistRepertoire"]').first().evaluate(e => {
          const r = e.closest('table').getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        const button = await box(page, jamButton(lang));
        const ticks = await page.evaluate(() => {
          const cbs = [...document.querySelectorAll('tr[id*="repArtistRepertoire"]')]
            .filter(r => r.style.display !== 'none').map(r => r.querySelector('td:first-child input').getBoundingClientRect());
          const x = Math.min(...cbs.map(r => r.left)), y = Math.min(...cbs.map(r => r.top));
          return { x: x + scrollX, y: y + scrollY, w: Math.max(...cbs.map(r => r.right)) - x, h: Math.max(...cbs.map(r => r.bottom)) - y };
        });
        const practice = await page.evaluate(() => {
          const cells = [...document.querySelectorAll('tr[id*="repArtistRepertoire"]')]
            .filter(r => r.style.display !== 'none').map(r => r.querySelector('td:nth-child(5)').getBoundingClientRect());
          const x = Math.min(...cells.map(r => r.left)), y = Math.min(...cells.map(r => r.top));
          return { x: x + scrollX, y: y + scrollY, w: Math.max(...cells.map(r => r.right)) - x, h: Math.max(...cells.map(r => r.bottom)) - y };
        });
        const buttons = await page.locator(jamButton(lang)).evaluate(b => {
          const r = b.parentElement.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        // Little room at the top: the search box of Searchable tables sits right above the table.
        return { clip: around([table, buttons], { top: 3, right: 10, bottom: 10, left: 10 }), targets: { button, ticks, practice } };
      },
    },

    'item-details': {
      // The details page of your first usable item.
      url: async ({ host, charId }, page) => {
        await page.goto(gameUrl(host, `Character/Items/${charId}`));
        await page.waitForTimeout(1500);
        const [first] = await usableItems(page);
        if (!first) throw new Error('No usable item (with a Use button) on your Items page');
        return gameUrl(host, `Character/ItemDetails/${first.id}`);
      },
      // The extension's button copies the game's name attribute but has no id.
      ready: 'input[type="submit"][name*="ItemUse"]:not([id])',
      notReady: 'No & Timer button on the item details page.',
      async measure({ page }) {
        const use = await box(page, 'input[type="submit"][id*="btnItemUse"]');
        const timer = await box(page, 'input[type="submit"][name*="ItemUse"]:not([id])');
        const itemBox = await page.locator('input[type="submit"][id*="btnItemUse"]').evaluate(b => {
          const r = b.closest('div.box').getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        return { clip: around([itemBox], 10), targets: { use, timer } };
      },
    },

    'item-icons': {
      url: ({ host, charId }) => gameUrl(host, `Character/Items/${charId}`),
      ready: 'tr[id*="trItemGroup"]',
      // Gives two usable items a timer in this throwaway profile (one waiting, one ready), shows
      // them, and hides every other row.
      async prepare({ page, sw, info }) {
        await page.waitForTimeout(1500);
        const items = (await usableItems(page)).slice(0, 3);
        if (items.length < 3) throw new Error('Need three usable items (with a Use button) on your Items page');
        const now = Date.now();
        const timers = { [info.charId]: {
          [items[1].id]: { timerTimeStamp: now + 5 * 3600e3, name: items[1].name, now },
          [items[2].id]: { timerTimeStamp: now - 3600e3, name: items[2].name, now: now - 6 * 3600e3 },
        } };
        await sw.evaluate(t => chrome.storage.sync.set({ timers: t }), timers);
        await page.reload();
        await page.waitForFunction(() => [...document.querySelectorAll('span')].some(s => s.textContent === '⏰'));
        // The Collect Autographs box is added above the list a little later and would push it down
        // after the measuring: wait for it (when you have books), then hide every other box.
        await page.waitForSelector('#start-collection', { timeout: 8000 }).catch(() => {});
        // Hide every other row of the table (other items and the category rows), but not the head.
        await page.evaluate(ids => {
          const table = document.querySelector('tr[id*="trItemGroup"]').closest('table');
          document.querySelectorAll('#ppm-content div.box').forEach(b => { if (!b.contains(table)) b.style.display = 'none'; });
          table.querySelectorAll('tbody tr').forEach(tr => {
            if (!ids.some(id => tr.querySelector(`a[href*="/ItemDetails/${id}"]`))) tr.style.display = 'none';
          });
        }, items.map(i => i.id));
        return { ids: items.map(i => i.id) };
      },
      async measure({ page }, { ids }) {
        const span = text => page.evaluate(t => {
          const s = [...document.querySelectorAll('tr[id*="trItemGroup"] span')].find(e => e.textContent === t && e.offsetParent);
          const r = s.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        }, text);
        const rows = await rowsBox(page, ids);
        return { clip: around([rows], 10), targets: { bolt: await span('⚡'), waiting: await span('⏳'), ready: await span('⏰') } };
      },
    },
  },
};
