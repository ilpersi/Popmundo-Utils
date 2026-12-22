// Tour Bus Helper: the 🚌 icon of the Tour Bus Book Helper with the booking form it fills in,
// and a plan of the Tour Bus Batch Scheduler. Nothing here acts in the game: the 🚌 icon only
// fills in the form (nothing is booked), and Plan only reads pages (Apply is never clicked).
//
// A 🚌 icon only shows when a show has no trip booked to reach it. So that a fully booked
// schedule still shows one, the pipeline leaves one booked trip (its "Transport leaves town" and
// "Transport arrives" rows) out of the Schedule page the browser receives, for the page itself and
// for the Batch Scheduler's own reading of it. The trip stays booked in the game.
// --trip <n> picks the trip left out (default: the 2nd "Transport leaves town" row).
import { box, around } from '../lib/measure.mjs';
import { ownIds, gameUrl, replaceWords, bandName, FAKE_BAND } from '../lib/game-page.mjs';
import { nextSlot } from '../lib/pace.mjs';

const SCHEDULE = '**/World/Popmundo.aspx/Artist/Schedule/**';
const BATCH = '#pm-tour-bus-batch-scheduler';
const BOX_OF = title => `#ppm-content div.box:has(> h2:text-is("${title}"))`;

let trip = 2;

// The HTML of the Schedule page without the n-th trip: the n-th "Transport leaves town" row
// (sort key 8) and the "Transport arrives" row (sort key 9) right after it.
function dropTrip(html, n) {
  const start = html.indexOf('id="tableschedule"');
  if (start < 0) return html;
  const row = /<tr\b[^>]*>(?:(?!<\/tr>)[\s\S])*?<\/tr>/g;
  row.lastIndex = start;
  const cut = [];
  let leaves = 0;
  for (let m = row.exec(html); m; m = row.exec(html)) {
    if (cut.length === 1) {
      if (/class="sortkey">\s*9\s*</.test(m[0])) { cut.push([m.index, row.lastIndex]); break; }
    } else if (/class="sortkey">\s*8\s*</.test(m[0]) && ++leaves === n) cut.push([m.index, row.lastIndex]);
  }
  if (cut.length < 2) return html;
  return html.slice(0, cut[0][0]) + html.slice(cut[0][1], cut[1][0]) + html.slice(cut[1][1]);
}

async function withoutTrip(route) {
  if (route.request().method() !== 'GET') return route.fallback();
  await nextSlot();
  const response = await route.fetch();
  await route.fulfill({ response, body: dropTrip(await response.text(), trip) });
}

async function scheduleUrl({ host }, page) {
  page.setDefaultNavigationTimeout(120000); // the Schedule page is long and the game can be slow
  const { artist } = await ownIds(page, host);
  await page.route(SCHEDULE, withoutTrip);
  return gameUrl(host, `Artist/Schedule/${artist}`);
}

// Leave the page as the game sends it for the next shots, and replace the band's name.
async function common({ page, opt, onRestore }) {
  onRestore(() => page.unroute(SCHEDULE, withoutTrip));
  const band = await bandName(page);
  if (band) await replaceWords(page, [[band, FAKE_BAND]], '#ppm-content');
}

const hide = (page, selectors) => page.evaluate(sels => sels.forEach(sel =>
  document.querySelectorAll(sel).forEach(e => { e.style.display = 'none'; })), selectors);

const boxOf = (page, selector) => page.locator(selector).first().evaluate(e => {
  const r = e.getBoundingClientRect();
  return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
});

export default {
  shots: {
    book: {
      url: async (info, page) => {
        trip = 2;
        return scheduleUrl(info, page);
      },
      ready: '.bsh-book-transport',
      notReady: 'No 🚌 icon on the Schedule page. Is the band\'s schedule at least two shows in two cities, and is the account VIP?',
      async prepare(ctx) {
        const { page } = ctx;
        await common(ctx);
        // Fill in the form the way a click on the icon does.
        await page.click('.bsh-book-transport');
        await page.waitForTimeout(800);
        // Keep the rows around the icon: the show before it, the show with the icon, and one
        // row on each side.
        await page.evaluate(() => {
          const rows = [...document.querySelectorAll('table#tableschedule tbody tr')];
          const at = rows.findIndex(r => r.querySelector('.bsh-book-transport'));
          let prev = at - 1;
          while (prev > 0 && rows[prev].querySelector('.sortkey')?.textContent.trim() !== '1') prev--;
          rows.forEach((r, i) => { if (i < prev - 1 || i > at + 1) r.style.display = 'none'; });
          // The search box and the paging of the sortable table add nothing here.
          document.querySelectorAll('#tableschedule_wrapper .dataTables_filter, #tableschedule_wrapper .dataTables_info, #tableschedule_wrapper .dataTables_paginate')
            .forEach(e => { e.style.display = 'none'; });
        });
        // Only the schedule and the transport form: hide every other box (the Batch Scheduler,
        // Add manual entry, ...).
        await page.evaluate(() => {
          const table = document.querySelector('table#tableschedule');
          const form = document.querySelector('select[name$="ddlDepartureCity"]');
          document.querySelectorAll('#ppm-content div.box').forEach(b => {
            if (!b.contains(table) && !b.contains(form)) b.style.display = 'none';
          });
        });
      },
      async measure({ page }) {
        const icon = await box(page, '.bsh-book-transport');
        const form = await page.evaluate(() => {
          const sels = ['ddlDepartureCity', 'ddlArrivalCity', 'ddlDepartureDate', 'ddlDepartureTime']
            .map(n => document.querySelector(`select[name$="${n}"]`)).filter(Boolean)
            .map(s => (s.offsetParent ? s : s.parentElement).getBoundingClientRect());
          const x = Math.min(...sels.map(r => r.left)), y = Math.min(...sels.map(r => r.top));
          return { x: x + scrollX, y: y + scrollY, w: Math.max(...sels.map(r => r.right)) - x, h: Math.max(...sels.map(r => r.bottom)) - y };
        });
        const button = await box(page, 'input[type="submit"][name$="btnBookTransport"]');
        const tableBox = await page.locator('table#tableschedule').evaluate(t => {
          const r = (t.closest('div.box') ?? t).getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        const formBox = await page.locator('select[name$="ddlDepartureCity"]').evaluate(s => {
          const r = s.closest('div.box').getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        });
        return { clip: around([tableBox, formBox], 10), targets: { icon, form, button } };
      },
    },

    batch: {
      // A short plan reads well: the next 3 days.
      storage: { tb_batch_days: 3 },
      url: async (info, page) => {
        trip = 2;
        return scheduleUrl(info, page);
      },
      ready: BATCH,
      notReady: 'No Tour Bus Batch Scheduler box on the Schedule page. Is the account VIP?',
      async prepare(ctx) {
        const { page } = ctx;
        // Plan reads the Schedule page, the band's vehicle, its preferences and the local time.
        await page.click(`${BATCH} input[type="button"]:not([disabled]) >> nth=0`);
        await page.waitForFunction(sel => document.querySelector(sel)?.querySelector('h3, table, ul'), BATCH, { timeout: 120000 });
        // The itinerary rows get taller once their small icons have loaded.
        await page.waitForFunction(sel => [...document.querySelectorAll(`${sel} img`)].every(i => i.complete), BATCH, { timeout: 30000 });
        await page.waitForTimeout(300);
        await common(ctx);
      },
      async measure({ page }) {
        const scheduler = await boxOf(page, BATCH);
        const buttons = await page.evaluate(sel => [...document.querySelectorAll(`${sel} input[type="button"]`)]
          .filter(b => b.offsetParent).map(b => {
            const r = b.getBoundingClientRect();
            return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
          }), BATCH);
        const [plan, apply] = buttons;
        const part = selector => page.locator(`${BATCH} ${selector}`).first().evaluate(e => {
          const r = e.getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
        }).catch(() => null);
        // The output: summary, counts, route heading + strip, itinerary heading + table.
        const counts = await part('div > p:has(span) >> nth=0');
        const route = await part('h3 + div');
        const itinerary = await part('h3 + table');
        // No room at the top: the element above the box would show in the corner.
        return { clip: around([scheduler], { top: 0, right: 10, bottom: 10, left: 10 }), targets: { plan, apply, counts, route, itinerary } };
      },
    },
  },
};
