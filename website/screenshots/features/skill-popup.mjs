// Popup Options: the skill popup, open over your Skills page. It only reads pages: pointing at
// a skill name makes the extension fetch that skill's help page.
import { box, around } from '../lib/measure.mjs';

const LINK = 'a[href^="/World/Popmundo.aspx/Help/SkillType"]';

export default {
  shots: {
    skill: {
      url: ({ charId, host }) => `https://${host}/World/Popmundo.aspx/Character/Skills/${charId}`,
      ready: LINK,
      fullPage: false, // the popup is fixed to the window; the shot fits in it
      notReady: 'No skill links found. Is the character id right?',

      async prepare({ page, opt }) {
        // Hide everything that is not the skills table: the box with the character's name and
        // picture, the intro text, the side menu and the page heading.
        const keep = parseInt(opt('rows', '6'), 10); // first N rows only (--rows <n>)
        await page.locator(LINK).first().evaluate((a, [n, id]) => {
          const table = a.closest('table');
          for (let e = table.previousElementSibling; e; e = e.previousElementSibling) e.style.display = 'none';
          for (let e = table.nextElementSibling; e; e = e.nextElementSibling) e.style.display = 'none';
          const content = table.parentElement;
          for (const sib of content.parentElement.children) if (sib !== content) sib.style.visibility = 'hidden';
          // Keep the chosen skill's row (and one after it) visible too.
          const rows = [...table.tBodies[0].rows];
          const target = id ? rows.findIndex(r => r.querySelector(`a[href$="/${id}"]`)) : -1;
          rows.slice(Math.max(n, target + 2)).forEach(r => { r.style.display = 'none'; });
        }, [keep, opt('skill')]);
        // Point at a skill name. The list is sorted by name in the game's language, so pick the
        // skill by its id (--skill <SkillType id>) to show the same one in every language.
        // Without --skill, try the skills in order until one has details to show.
        // The popup follows the mouse and is fixed to the window: the page must not scroll after.
        const links = page.locator(LINK);
        const wanted = opt('skill');
        const order = wanted
          ? [await links.evaluateAll((as, id) => as.findIndex(a => a.getAttribute('href').endsWith(`/${id}`)), wanted)]
          : [...Array(Math.min(await links.count(), 6)).keys()];
        if (order[0] === -1) throw new Error(`Skill ${wanted} is not on the Skills page`);
        const popup = page.locator('.pm-popup:visible');
        let index = -1;
        for (const i of order) {
          const b = await links.nth(i).boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          const ok = await popup.locator('.pm-popup-content table').waitFor({ timeout: 20000 }).then(() => true, () => false);
          if (ok) { index = i; break; }
          await page.mouse.move(0, 0);
          await page.waitForTimeout(300);
        }
        if (index === -1) {
          const shown = await page.locator('.pm-popup').evaluateAll(ps => ps.map(p => `${p.style.display}: ${p.textContent.trim().slice(0, 80)}`).filter(t => !t.startsWith('none')));
          throw new Error(`The skill popup did not show its details. Visible popups: ${JSON.stringify(shown)}`);
        }
        const href = await links.nth(index).getAttribute('href');
        console.log(`    skill popup for skill ${href.split('/').pop()} (pass --skill to pick it)`);
        // Keep the first 5 lines of the popup's list so it does not cover the whole shot.
        await popup.locator('.pm-popup-content table').first().evaluate(t => {
          [...t.querySelectorAll('tbody tr')].slice(5).forEach(r => { r.style.display = 'none'; });
        });
        // Taking a screenshot makes the page see the mouse leave the link, and the popup closes.
        // Stop that event before it reaches the link, so the popup stays open.
        await page.evaluate(() => window.addEventListener('mouseleave', e => e.stopImmediatePropagation(), true));
        await page.waitForTimeout(400); // let the popup settle at its final position
        return { index };
      },

      async measure({ page }, { index }) {
        const targets = {
          link: await box(page, `${LINK} >> nth=${index}`),
          popup: await box(page, '.pm-popup:visible'),
          table: await page.locator(LINK).first().evaluate(a => {
            const r = a.closest('table').getBoundingClientRect();
            return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height };
          }),
        };
        const clip = around([targets.table, targets.popup], 12);
        return { clip, targets };
      },
    },
  },
};
