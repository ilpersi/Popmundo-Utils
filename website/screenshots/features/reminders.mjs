// Reminders: the Add Reminder window of the options page (opened, never saved).
import { optionsShot } from '../lib/options-shot.mjs';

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
  },
};
