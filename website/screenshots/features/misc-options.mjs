// Misc Options: the main card of the tab, the Missing achievements box (Achievements page), the
// Mass Item Sender list (Offer item page), the Item Category Searcher (Shopping Assistant page) and
// the Skill Category Searcher (University Finder page) with results. The searchers only search the
// extension's own lists: no result is clicked, so the game's forms are left alone. The Mass Item
// Sender shot ticks items in the list but never clicks Offer multiple items: nothing is offered.
//
// The Offer item page is the one for another character: give their id on the command line as
// POPMUNDO_RECIPIENT=<id>, never in a file.
import { optionsShot } from '../lib/options-shot.mjs';
import { box, around } from '../lib/measure.mjs';
import { gameUrl } from '../lib/game-page.mjs';

// A word that finds a few guitars in the item names of each game language.
const SEARCH = { en: 'guitar', pt_BR: 'guitarra', tr: 'gitar' };
// A word that finds a few skills in the skill names of each game language.
const SKILL_SEARCH = { en: 'guitar', pt_BR: 'música', tr: 'gitar' };

const parent = id => `#${id} >> xpath=..`;

// A category searcher box with the results of a search.
const searcherShot = ({ path, option, id, words }) => ({
  url: ({ host }) => gameUrl(host, path),
  storage: { [option]: true },
  ready: `#${id}-search`,
  async prepare({ page, lang }) {
    await page.fill(`#${id}-search`, words[lang]);
    await page.waitForSelector(`#${id} table tbody tr`);
    await page.mouse.move(0, 0);
  },
  async measure({ page }) {
    return {
      clip: around([await box(page, `#${id}`)], 10),
      targets: { search: await box(page, `#${id}-search`), results: await box(page, `#${id} table`) },
    };
  },
});

export default {
  shots: {
    tab: optionsShot({
      tab: 'tab-misc',
      targets: {
        card: '#tab-misc .card',
        achievements: parent('achievement_tracker_enable'),
        display: [parent('progress_bar_percent'), parent('show_msg_helper')],
        sender: parent('mass_item_sender'),
        shopping: parent('item_category_searcher_enable'),
        university: parent('skill_category_searcher_enable'),
      },
      clip: ['card'],
    }),

    achievements: {
      url: ({ host, charId }) => gameUrl(host, `Character/Achievements/${charId}`),
      storage: { achievement_tracker_enable: true },
      ready: '#pm-achievement-tracker h2',
      async prepare({ page, opt }) {
        await page.click('#pm-achievement-tracker h2');
        // Keep the first rows of the list so the picture stays short (default 6, --rows <n>).
        const keep = parseInt(opt('rows', '6'), 10);
        await page.evaluate(n => [...document.querySelectorAll('#pm-achievement-tracker tbody tr')].slice(n)
          .forEach(r => { r.style.display = 'none'; }), keep);
      },
      async measure({ page }) {
        const panel = await box(page, '#pm-achievement-tracker');
        return {
          clip: around([panel], { top: 0, right: 10, bottom: 10, left: 10 }), // the Searchable tables box sits right above
          targets: {
            title: await box(page, '#pm-achievement-tracker h2'),
            filters: await box(page, '#pm-achievement-tracker p:has(input[type="checkbox"])'),
            list: await box(page, '#pm-achievement-tracker table'),
          },
        };
      },
    },

    offer: {
      url: ({ host }) => {
        const to = process.env.POPMUNDO_RECIPIENT;
        if (!/^\d+$/.test(to ?? '')) throw new Error('The offer shot needs the id of the character to offer to: POPMUNDO_RECIPIENT=<id>');
        return gameUrl(host, `Character/OfferItem/${to}`);
      },
      ready: '#popmundo-utils-mis-dd-header',
      notReady: 'No multiple-item list on the Offer item page. Is Mass item sender on, and do you have items to offer?',
      async prepare({ page, opt }) {
        // Wait for the list of items (the extension first reads your open offers).
        await page.waitForFunction(() => document.querySelectorAll('#popmundo-utils-mis-dd-list .popmundo-utils-mis-cb').length > 0);
        // Items with a text of their own (a card, a signed item: "…") can name real players: leave
        // them out of the list. Hidden before anything is ticked, so none of them is ticked either.
        await page.evaluate(() => document.querySelectorAll('#popmundo-utils-mis-dd-list .popmundo-utils-mis-cb').forEach(cb => {
          const row = cb.closest('label') ?? cb.parentElement;
          if (/["“”«»]/.test(row.textContent)) { row.style.display = 'none'; cb.disabled = true; }
        }));
        await page.click('#popmundo-utils-mis-dd-header');
        const ticks = parseInt(opt('ticks', '3'), 10);
        const boxes = page.locator('#popmundo-utils-mis-dd-list .popmundo-utils-mis-cb:not([disabled])');
        for (let i = 0; i < Math.min(ticks, await boxes.count()); i++) await boxes.nth(i).check();
        await page.waitForSelector('#popmundo-utils-mis-submit-multi', { state: 'visible' });
        await page.mouse.move(0, 0);
        // The list opens upwards, over what is above the box: hide that, for a clean picture.
        await page.evaluate(() => {
          const offer = document.querySelector('#popmundo-utils-mis-multi-panel').closest('div.box');
          document.querySelectorAll('#ppm-content div.box').forEach(b => {
            if (b !== offer && !b.contains(offer) && (b.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING)) b.style.visibility = 'hidden';
          });
        });
      },
      async measure({ page }) {
        const offerBox = await page.locator('#popmundo-utils-mis-multi-panel').evaluate(p => {
          const r = (p.closest('div.box') ?? p).getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        const header = await box(page, '#popmundo-utils-mis-dd-header');
        const list = await box(page, '#popmundo-utils-mis-dd-list');
        // The ticked rows (the outline of the whole list would touch the box under it).
        const ticked = await page.evaluate(() => {
          const rs = [...document.querySelectorAll('#popmundo-utils-mis-dd-list .popmundo-utils-mis-cb:checked')]
            .map(c => (c.closest('label') ?? c.parentElement).getBoundingClientRect());
          const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top));
          return { x: x + scrollX, y: y + scrollY, w: Math.max(...rs.map(r => r.right)) - x, h: Math.max(...rs.map(r => r.bottom)) - y };
        });
        const button = await box(page, '#popmundo-utils-mis-submit-multi');
        return { clip: around([offerBox, list], 10), targets: { header, ticked, button } };
      },
    },

    searcher: searcherShot({
      path: 'Character/ShoppingAssistant', option: 'item_category_searcher_enable',
      id: 'pm-item-category-searcher', words: SEARCH,
    }),

    'skill-searcher': searcherShot({
      path: 'Help/UniversityFinder', option: 'skill_category_searcher_enable',
      id: 'pm-skill-category-searcher', words: SKILL_SEARCH,
    }),
  },
};
