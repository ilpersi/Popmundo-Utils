// Using the options page: the tabs, the search box, the theme button and the save bar.
// A real page of the extension, opened in a throwaway browser profile: nothing is saved.
export default {
  shots: {
    overview: {
      extensionPage: 'options/options.html',
      ready: '.pm-sidebar .pm-nav__item',
      fullPage: false, // the save bar is fixed to the bottom of the window

      async prepare({ page }) {
        await page.setViewportSize({ width: 1100, height: 600 });
        // An unpacked extension shows a Developer tab; a normal install does not.
        await page.addStyleTag({ content: '#nav-developer{display:none !important}' });
        // Change one switch on the open tab so the save bar appears (never saved).
        await page.locator('.tab-content-section:visible input[type="checkbox"]:not([data-no-dirty])').first().click();
        await page.locator('#savebar.is-visible').waitFor({ timeout: 5000 });
        await page.waitForTimeout(400); // let the bar finish sliding in
        await page.mouse.move(0, 0);
        return {};
      },

      async measure({ page }) {
        const box = sel => page.locator(sel).first().evaluate(e => {
          const r = e.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        });
        const vp = page.viewportSize();
        return {
          clip: { x: 0, y: 0, width: vp.width, height: vp.height },
          targets: {
            tabs: await box('.pm-sidebar nav, .pm-sidebar .pm-nav'),
            search: await box('.pm-search'),
            theme: await box('#theme-toggle'),
            savebar: await box('#savebar'),
          },
        };
      },
    },
  },
};
