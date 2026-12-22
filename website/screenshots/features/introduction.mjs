// Introduction: the Popmundo Utils box in the game's side menu, with its Options link.
import { box, around } from '../lib/measure.mjs';
import { gameUrl } from '../lib/game-page.mjs';

const BOX = '#ppm-sidemenu div.box:has(> h2:text-is("Popmundo Utils"))';

export default {
  shots: {
    menu: {
      url: ({ host }) => gameUrl(host, 'Character'),
      ready: BOX,
      async prepare({ page }) {
        // An unpacked (development) install adds a Developer link that store installs do not have.
        await page.locator(`${BOX} li`).first().evaluate(li => { li.style.display = 'none'; });
      },
      async measure({ page }) {
        const menu = await box(page, BOX);
        const title = await box(page, `${BOX} > h2`);
        // The links in order: Developer (hidden), Options, Report an Issue.
        const options = await box(page, `${BOX} li >> nth=1 >> a`);
        return { clip: around([menu], 10), targets: { box: title, options } };
      },
    },
  },
};
