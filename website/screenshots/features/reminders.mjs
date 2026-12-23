// Reminders: the Add Reminder window of the options page (opened, never saved), and a reminder
// plus an item-ready notification on your Character page. Both notifications come from options
// set in the throwaway profile only; nothing is saved in the game.
import { optionsShot } from '../lib/options-shot.mjs';
import { box, around } from '../lib/measure.mjs';
import { gameUrl } from '../lib/game-page.mjs';

// The reminder's text, in the language of each image. [year] and [yearday] show how tags work.
const TEXT = {
  en: 'Band rehearsal tonight! (year [year], day [yearday])',
  pt_BR: 'Ensaio da banda hoje à noite! (ano [year], dia [yearday])',
  tr: 'Bu akşam grup provası! ([year]. yıl, [yearday]. gün)',
};

const parent = id => `#${id} >> xpath=..`;

export default {
  shots: {
    add: optionsShot({
      tab: 'tab-reminders',
      viewport: { width: 1100, height: 800 },
      fullPage: false, // the window is fixed to the browser window
      async setup(page) {
        await page.click('#add-reminder-btn');
        await page.locator('#reminderModal .modal-content').waitFor({ state: 'visible' });
        await page.waitForTimeout(500); // let the window finish fading in
      },
      targets: {
        window: '#reminderModal .modal-content',
        type: [parent('type_yearday'), parent('type_weekday')],
        game: [parent('reminder_for_popmundo'), parent('reminder_for_great_heist')],
        text: '#reminder_text',
        add: '#save-reminder-btn',
      },
      clip: ['window'],
      pad: 0,
    }),

    notification: {
      url: ({ host, charId }) => gameUrl(host, `Character/Items/${charId}`),
      ready: 'tr[id*="trItemGroup"]',
      async prepare({ page, sw, info, lang }) {
        // One real item of yours, as a timer that ran out an hour ago.
        await page.waitForTimeout(1500);
        const item = await page.evaluate(() => {
          const tr = [...document.querySelectorAll('tr[id*="trItemGroup"]')]
            .find(r => r.querySelector('input[type="image"][src*="Static/Icons/Item_Use"], input[type="image"][src*="Static/Icons/Item_Tune"]'));
          const a = tr?.querySelector('td:nth-child(2) a[href*="/ItemDetails/"]');
          return a && { id: a.getAttribute('href').match(/ItemDetails\/(\d+)/)[1], name: a.textContent.trim() };
        });
        if (!item) throw new Error('No usable item (with a Use button) on your Items page');
        const now = Date.now();
        const weekday = new Date().getDay() || 7; // ISO weekday, as reminders-script.js reads it
        await sw.evaluate(s => chrome.storage.sync.set(s), {
          timers: { [info.charId]: { [item.id]: { timerTimeStamp: now - 3600e3, name: item.name, now: now - 6 * 3600e3 } } },
          user_reminders: [{ id: 'docs-sample', type: 'weekday', dayValue: weekday, text: TEXT[lang], description: '',
            active: true, forPopmundo: true, forGreatHeist: true }],
          dismissed_reminders: [],
          reminders_show_timers: true,
        });
        await page.goto(gameUrl(info.host, 'Character'));
        await page.waitForSelector('#notifications [id^="reminder-timer-"]');
        // The game's "Loading status..." line goes away once its own notifications have loaded.
        await page.waitForSelector('#notifications .notification-loading', { state: 'detached', timeout: 10000 })
          .catch(() => page.evaluate(() => document.querySelectorAll('#notifications .notification-loading').forEach(e => { e.style.display = 'none'; })));
        // For the picture only: a narrower notification area (so the text is not shrunk on the docs
        // page) and a small gap between the two lines (so their outlines do not touch).
        await page.evaluate(() => {
          const area = document.querySelector('#notifications');
          area.style.cssText += ';width:620px;margin-left:auto;margin-right:auto';
          document.querySelector('#notifications [id^="reminder-timer-"]').style.marginTop = '12px';
        });
      },
      async measure({ page }) {
        const reminder = await box(page, '#notifications [id="reminder-docs-sample"]');
        const ready = await box(page, '#notifications [id^="reminder-timer-"]');
        return { clip: around([reminder, ready], 4), targets: { reminder, ready } };
      },
    },
  },
};
