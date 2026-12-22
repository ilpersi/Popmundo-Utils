// Switch the game's own language (an account setting) for each docs language, and always put
// the owner's original language back, also when a capture fails.
//
// The setting is the "Game Language" drop-down on Language and Regional Settings
// (/User/Popmundo.aspx/User/LanguageSettings), saved with its "Save" button. The same form also
// holds the time zone and date format; they are sent back unchanged.
import { chromium } from 'playwright';
import fs from 'fs';
import { AUTH_STATE } from './config.mjs';
import { saveSession } from './browser.mjs';
import { paceGameRequests } from './pace.mjs';

const PATH = '/User/Popmundo.aspx/User/LanguageSettings';
const SELECT = '#ctl00_cphLeftColumn_ctl00_ddlLanguage';
const SAVE = 'input[name="ctl00$cphLeftColumn$ctl00$btnSetLocale"]';

// Game Language values for each docs language (values of the drop-down's options).
export const GAME_LANG = { en: '2' /* US English */, pt_BR: '50' /* Portuguese, Brazil */, tr: '19' /* Turkish */ };

async function readLanguage(page, host) {
  await page.goto(`https://${host}${PATH}`);
  const sel = page.locator(SELECT);
  await sel.waitFor({ timeout: 20000 }).catch(() => { throw new Error('Language Settings page not found. Is the saved login still valid? Run: npm run login'); });
  return sel.evaluate(s => ({ value: s.value, name: s.selectedOptions[0]?.textContent.trim() }));
}

// Set the Game Language on `page` (already logged in) and check that it was saved.
export async function setGameLanguage(page, host, value) {
  const current = await readLanguage(page, host);
  if (current.value === value) return current;
  await page.selectOption(SELECT, value);
  await page.click(SAVE); // the click waits for the form post's page load to start
  await page.waitForLoadState('load');
  // Saving the language gives the browser a new session cookie and the old one stops working.
  // Write the new cookies back at once, so the next browser can still log in.
  await saveSession(page.context());
  const now = await readLanguage(page, host);
  if (now.value !== value) throw new Error(`Game language is "${now.name}" after saving, expected value ${value}`);
  return now;
}

// A plain headless browser with the saved login, for reading and restoring the setting.
async function withSettingsPage(fn) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await paceGameRequests(ctx);
    await ctx.addCookies(JSON.parse(fs.readFileSync(AUTH_STATE, 'utf8')).cookies);
    try { return await fn(await ctx.newPage()); }
    finally { await saveSession(ctx); }
  } finally {
    await browser.close();
  }
}

// run(lang, gameLang) is called once per docs language, with its own logged-in browser. It must
// call `await gameLang.enter(page)` before capturing and `await gameLang.leave(page)` in a
// `finally` before closing the browser. The language is put back in that same browser, because
// the game drops older session cookies, so a second browser may no longer be logged in.
export async function withGameLanguage({ host }, langs, run) {
  const original = await withSettingsPage(page => readLanguage(page, host));
  console.log(`Game language now: ${original.name}. It is put back after each language.`);
  for (const lang of langs) {
    await run(lang, {
      enter: async page => {
        const set = await setGameLanguage(page, host, GAME_LANG[lang]);
        console.log(`  game language set to ${set.name}`);
      },
      leave: async page => {
        let back;
        try { back = await setGameLanguage(page, host, original.value); }
        catch (e) { throw new Error(`Could not put the game language back to ${original.name} (${e.message}). Set it back by hand at ${PATH}`); }
        console.log(`  game language restored to ${back.name}`);
      },
    });
  }
  // A last check from a separate browser, with the login file the capture browsers left behind.
  const now = await withSettingsPage(page => readLanguage(page, host));
  console.log(now.value === original.value
    ? `Checked: game language is ${now.name}.`
    : `WARNING: game language is ${now.name}, not ${original.name}. Set it back by hand at ${PATH}`);
}
