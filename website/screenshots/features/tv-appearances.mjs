// TV Appearances: your band's TV Appearances page with the checker's verdicts, and the same
// invitation shown in each of the three layouts. The checker only reads pages; nothing here
// accepts, declines or cancels anything.
import { box, around } from '../lib/measure.mjs';
import { ownIds, gameUrl, replaceWords, bandName, FAKE_BAND } from '../lib/game-page.mjs';
import { msg } from '../lib/i18n.mjs';

// With 2 free hours as the limit, an appearance with only 1 free hour next to it shows Tight.
const STORAGE = { tv_enable: true, tv_tight_hours: 2 };
const PICK = 'tr[data-docs-pick]';
const LAYOUTS = [['timeline', 'optTvLayoutTimeline'], ['inline', 'optTvLayoutInline'], ['badge', 'optTvLayoutBadge']];

const tvUrl = async ({ host }, page) => gameUrl(host, `Artist/TVAppearances/${(await ownIds(page, host)).artist}`);

// Wait until every verdict is in (no "Checking…" label left).
const verdictsIn = page => page.waitForFunction(
  () => document.querySelector('.pm-tv-pill') && !document.querySelector('.pm-tv-pill.pm-tv-checking'), null, { timeout: 60000 });

async function hideBand(page) {
  const band = await bandName(page);
  if (band) await replaceWords(page, [[band, FAKE_BAND]], '#ppm-content');
}

// Open the page, retrying once: a navigation that starts while the checker is still fetching
// can be aborted.
async function openTv(page, url) {
  try { await page.goto(url); } catch { await page.waitForTimeout(2000); await page.goto(url); }
  await verdictsIn(page);
  await hideBand(page);
}


export default {
  shots: {
    page: {
      url: tvUrl,
      storage: { ...STORAGE, tv_layout: 'timeline' },
      ready: '.pm-tv-summary',
      async prepare({ page }) {
        await verdictsIn(page);
        await hideBand(page);
        // Keep the picture short: in the scheduled appearances, show only the ones that are not
        // a plain Fits (when there is at least one such).
        await page.evaluate(() => {
          const tables = [...document.querySelectorAll('#ppm-content > table.data')];
          const sched = tables[tables.length - 1];
          const rows = [...sched.querySelectorAll('tr.pm-tv-row')];
          if (!rows.some(r => !r.querySelector('.pm-tv-pill.pm-tv-fits'))) return;
          rows.filter(r => r.querySelector('.pm-tv-pill.pm-tv-fits')).forEach(r => {
            r.style.display = 'none';
            if (r.previousElementSibling) r.previousElementSibling.style.display = 'none';
          });
        });
      },
      async measure({ page }) {
        const pill = v => box(page, `.pm-tv-pill.pm-tv-${v}`);
        // From the Invitations heading down to the end of the scheduled appearances table.
        const area = await page.evaluate(() => {
          const content = document.querySelector('#ppm-content');
          const heads = [...content.querySelectorAll(':scope > h2')];
          const tables = [...content.querySelectorAll(':scope > table.data')];
          const top = heads[0].getBoundingClientRect(), last = tables[tables.length - 1].getBoundingClientRect();
          return { x: last.x + scrollX, y: top.y + scrollY, w: last.width, h: last.bottom - top.y };
        });
        return {
          clip: around([area], 10),
          targets: {
            summary: await box(page, '.pm-tv-summary'),
            clash: await pill('clash'), fits: await pill('fits'), tight: await pill('tight'), unknown: await pill('unknown'),
            timeline: await box(page, '.pm-tv-row .pm-tv-day'),
            legend: await box(page, '.pm-tv-legend'),
          },
        };
      },
    },

    layouts: {
      url: tvUrl,
      storage: { ...STORAGE, tv_layout: 'timeline' },
      ready: '.pm-tv-summary',
      // Picture the first invitation once per layout, then lay the three pictures out one under
      // the other, each with the layout's name from the options page.
      async prepare({ page, sw, lang }) {
        const url = page.url();
        const parts = [];
        for (const [layout, key] of LAYOUTS) {
          await sw.evaluate(l => chrome.storage.sync.set({ tv_layout: l }), layout);
          await openTv(page, url);
          // The first appearance with a real verdict: in some game languages the invitations
          // cannot be checked (Portuguese leaves out the station), and those have no pop-up.
          await page.evaluate(() => {
            const pill = document.querySelector('#ppm-content .pm-tv-pill:not(.pm-tv-unknown):not(.pm-tv-checking)');
            let tr = pill.closest('tr');
            if (tr.classList.contains('pm-tv-row')) tr = tr.previousElementSibling;
            tr.dataset.docsPick = '';
            // Only that appearance (and its verdict row): no edge of a row or heading next to it.
            const verdict = tr.nextElementSibling?.matches('.pm-tv-row') ? tr.nextElementSibling : null;
            const table = tr.closest('table');
            table.querySelectorAll('tr').forEach(r => { if (r !== tr && r !== verdict) r.style.display = 'none'; });
            // What follows would sit under the badge's pop-up: hide it, and leave room below so the
            // pop-up opens downwards.
            // Everything before it goes, so it sits at the top of the page and no scrolling is
            // needed (the game's bar stays at the top of the window while you scroll).
            const content = document.querySelector('#ppm-content');
            let block = table;
            while (block.parentElement !== content) block = block.parentElement;
            for (let n = block.previousElementSibling; n; n = n.previousElementSibling) n.style.display = 'none';
            for (let n = block.nextElementSibling; n; n = n.nextElementSibling) n.style.visibility = 'hidden';
            block.after(Object.assign(document.createElement('div'), { style: 'height:600px' }));
            scrollTo(0, 0);
          });
          let popup = null;
          if (layout === 'badge') {
            // Hover again if the first one does not open the pop-up (the page can still be busy).
            popup = page.locator('.pm-popup:visible');
            for (let tries = 3; ; tries--) {
              await page.mouse.move(0, 0);
              await page.hover(`${PICK} .pm-tv-badge-cell .pm-tv-pill`);
              try { await popup.waitFor({ timeout: 10000 }); break; } catch (e) { if (tries <= 1) throw e; }
            }
            // A screenshot makes the page see the mouse leave; keep the pop-up open.
            await page.evaluate(() => window.addEventListener('mouseleave', e => e.stopImmediatePropagation(), true));
            await page.waitForTimeout(400);
          }
          const vp = await page.evaluate(() => {
            const tr = document.querySelector('tr[data-docs-pick]');
            const next = tr.nextElementSibling?.matches('.pm-tv-row') ? tr.nextElementSibling : tr;
            const pop = [...document.querySelectorAll('.pm-popup')].find(p => p.offsetParent || getComputedStyle(p).display !== 'none' && p.getBoundingClientRect().width);
            const rs = [tr, next, ...(pop ? [pop] : [])].map(e => e.getBoundingClientRect());
            const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top));
            return { x: x - 6, y: y - 6, width: Math.max(...rs.map(r => r.right)) - x + 12, height: Math.max(...rs.map(r => r.bottom)) - y + 12 };
          });
          const png = await page.screenshot({ clip: vp });
          parts.push({ label: msg(lang, key), src: `data:image/png;base64,${png.toString('base64')}`, w: vp.width, h: vp.height });
          if (popup) await page.mouse.move(0, 0);
        }
        await page.setContent(`<!DOCTYPE html><html><body style="margin:0;background:#d4d4d4;font:bold 13px Verdana,sans-serif;color:#333">
          ${parts.map((p, i) => `<section id="layout-${i}" style="padding:10px 10px 4px;width:max-content">
            <div style="margin:0 0 6px 2px">${p.label}</div>
            <img src="${p.src}" style="display:block;width:${p.w}px;height:${p.h}px;border-radius:6px;box-shadow:0 0 0 1px #b5b5b5"></section>`).join('')}
        </body></html>`);
        await page.waitForFunction(() => [...document.images].every(i => i.complete));
      },
      async measure({ page }) {
        const panels = await page.evaluate(() => [...document.querySelectorAll('section img')].map(i => {
          const r = i.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };
        }));
        const all = await page.evaluate(() => {
          const s = [...document.querySelectorAll('section')].map(e => e.getBoundingClientRect());
          return { x: 0, y: 0, w: Math.max(...s.map(r => r.right)), h: Math.max(...s.map(r => r.bottom)) };
        });
        return { clip: around([all], 0), targets: { timeline: panels[0], inline: panels[1], badge: panels[2] } };
      },
    },
  },
};
