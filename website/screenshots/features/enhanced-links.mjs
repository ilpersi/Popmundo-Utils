// Enhanced Links: the tab with one link turned on (Move to Locale, on by default) and its icon box,
// and the icons on your own Character page (with your name and private details replaced).
import { optionsShot } from '../lib/options-shot.mjs';
import { around } from '../lib/measure.mjs';
import { gameUrl, scrubOwnCharacter } from '../lib/game-page.mjs';

// Box around a game link and the icon links the extension put right after it.
const withIcons = (page, selector) => page.locator(selector).first().evaluate(a => {
  const parts = [a];
  for (let n = a.nextElementSibling; n && (n.tagName === 'SPAN' && !n.textContent.trim() || n.matches('a[style*="text-decoration"]')); n = n.nextElementSibling) parts.push(n);
  const rs = parts.map(p => p.getBoundingClientRect()).filter(r => r.width);
  const x = Math.min(...rs.map(r => r.left)), y = Math.min(...rs.map(r => r.top));
  return { x: x + scrollX, y: y + scrollY, w: Math.max(...rs.map(r => r.right)) - x, h: Math.max(...rs.map(r => r.bottom)) - y };
});

const ON = '.pm-link-chip-row:has(.pm-chip.is-on)';

export default {
  shots: {
    tab: optionsShot({
      tab: 'tab-enhanced-links',
      targets: {
        section: '#tab-enhanced-links',
        link: `${ON} .pm-chip`,
        icon: `${ON} .pm-link-icon-input`,
        reset: '#reset_icons',
      },
      clip: ['section'],
      pad: 0,
    }),

    icons: {
      url: ({ host }) => gameUrl(host, 'Character'),
      // Turn on a few links in this throwaway profile (Move to Locale is on by default).
      storage: { character_send_message: true, character_call: true, city_book_regular_flight: true, locale_characters_present: true },
      ready: '.charPresBox a[href*="/Locale/MoveToLocale/"]',
      async prepare({ page }) {
        await scrubOwnCharacter(page);
        // Keep the diary box, with only its lines that link a character; hide the boxes between.
        await page.evaluate(() => {
          const diary = document.querySelector('[id$="divRecentEvents"]');
          diary.querySelectorAll('li').forEach(li => {
            if (!li.querySelector('a[href*="/Character/"]')) li.style.display = 'none';
          });
          [...document.querySelectorAll('#ppm-content > div')].forEach(d => {
            if (d !== diary && !d.matches('.charPresBox')) d.style.display = 'none';
          });
          document.querySelectorAll('.charPresBox p:not(:first-of-type)').forEach(p => { p.style.display = 'none'; });
          // Without the picture the box keeps its height; let it shrink to the text.
          const pres = document.querySelector('.charPresBox');
          pres.style.cssText += ';height:auto;min-height:0';
          pres.querySelector('.characterPresentation').style.cssText += ';float:none;width:auto;min-height:0;height:auto';
        });
      },
      async measure({ page }) {
        const r = sel => page.locator(sel).first().evaluate(e => {
          const b = e.getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, w: b.width, h: b.height };
        });
        const targets = {
          character: await withIcons(page, '[id$="divRecentEvents"] li a[href*="/Character/"]'),
          city: await withIcons(page, '.charPresBox a[href*="/City/"]'),
          locale: await withIcons(page, '.charPresBox .characterPresentation a:not([style])[href*="/Locale/"]'),
        };
        const clip = around([await r('.charPresBox'), await r('[id$="divRecentEvents"]')], 10);
        return { clip, targets };
      },
    },
  },
};
