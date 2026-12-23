// Launch Chromium with the unpacked extension, in a given UI language, from a fresh profile.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { HERE, REPO, AUTH_STATE, LANGS } from './config.mjs';
import { paceGameRequests } from './pace.mjs';

// The extension's strings (chrome.i18n) follow the browser's UI language, not the page's.
// - Linux/Windows: Chromium's --lang flag sets it.
// - macOS: --lang is ignored and so is Playwright's `locale` option. Chromium takes its UI
//   language from the AppleLanguages user default, which can be given on its command line as
//   `-AppleLanguages (pt-BR)`. Playwright refuses non-flag arguments, so a tiny wrapper script
//   adds them. Chromium also reads "(pt-BR)" as a page to open: headless mode rejects that
//   ("Multiple targets are not supported"), so the browser runs headed, and the stray error
//   tab is closed below.
function launchOptions(lang) {
  const ui = LANGS[lang].browser;
  const extArgs = [`--disable-extensions-except=${REPO}`, `--load-extension=${REPO}`];
  if (process.platform !== 'darwin') {
    return { channel: 'chromium', headless: true, args: [...extArgs, `--lang=${ui}`] };
  }
  const dir = path.join(HERE, '.cache');
  fs.mkdirSync(dir, { recursive: true });
  const wrapper = path.join(dir, `chromium-${ui}.sh`);
  fs.writeFileSync(wrapper, `#!/bin/sh\nexec "${chromium.executablePath()}" -AppleLanguages "(${ui})" "$@"\n`, { mode: 0o755 });
  return { executablePath: wrapper, headless: false, args: [...extArgs, '--window-position=40,40'] };
}

// Returns { ctx, page, close }. With `live`, loads the cookies saved by login.mjs.
export async function launch({ lang = 'en', live = false, viewport = { width: 1000, height: 900 } } = {}) {
  // A fresh, separate profile for every launch: reusing one folder lets a new browser start
  // while the previous one still holds the profile lock, and that launch then hangs. Profiles
  // go in the system temp folder: a synced folder (such as OneDrive) races the clean-up.
  const removeProfile = p => {
    try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
    catch (e) { console.error(`  (could not remove the browser profile ${p}: ${e.code})`); }
  };
  let profile, ctx;
  // A headed launch on macOS now and then starts Chromium but never connects to it: give each
  // attempt 30 seconds and try up to three times.
  for (let attempt = 1; !ctx; attempt++) {
    profile = fs.mkdtempSync(path.join(os.tmpdir(), `popmundo-docs-${lang}-`));
    try {
      ctx = await chromium.launchPersistentContext(profile, {
        ...launchOptions(lang), viewport, deviceScaleFactor: 2, locale: LANGS[lang].browser, timeout: 30000,
      });
    } catch (e) {
      removeProfile(profile);
      if (attempt === 3 || e.name !== 'TimeoutError') throw e;
      console.log(`  (${lang}: browser launch timed out, retrying)`);
    }
  }
  const close = async () => {
    // The game hands out new session cookies while you browse and drops the old ones, so keep
    // the newest login for the next browser.
    if (live) await saveSession(ctx).catch(e => console.error('  could not save the login:', e.message));
    await ctx.close();
    removeProfile(profile);
  };
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const uiLang = await sw.evaluate(() => chrome.i18n.getUILanguage());
  if (!uiLang.toLowerCase().startsWith(LANGS[lang].browser.toLowerCase().slice(0, 2))) {
    await close();
    throw new Error(`Extension runs in "${uiLang}", expected "${LANGS[lang].browser}"`);
  }
  // An unpacked extension is a development install, and on first install background.js sets
  // the log level to Debug (0). Debug shows the debug panel and logs much more. Set it to
  // Error (3), what a store install gets, before any game page opens.
  const level = await sw.evaluate(async () => {
    for (let i = 0; i < 50; i++) { // wait for the install seeding, so it cannot overwrite ours
      if ((await chrome.storage.sync.get('log_level')).log_level !== undefined) break;
      await new Promise(r => setTimeout(r, 100));
    }
    await chrome.storage.sync.set({ log_level: 3 });
    return (await chrome.storage.sync.get('log_level')).log_level;
  });
  if (level !== 3) { await close(); throw new Error(`Log level is ${level}, expected 3 (Error)`); }
  if (live) {
    if (!fs.existsSync(AUTH_STATE)) { await close(); throw new Error('No saved session. Run: npm run login'); }
    await paceGameRequests(ctx);
    await ctx.addCookies(JSON.parse(fs.readFileSync(AUTH_STATE, 'utf8')).cookies);
  }
  // Use a new tab: a start-up tab can still be loading (about:blank, or the error page from
  // the macOS language argument) and would cut off our first navigation.
  const page = await ctx.newPage();
  for (const p of ctx.pages()) if (p !== page) await p.close();
  return { ctx, page, sw, extensionId: new URL(sw.url()).host, close };
}

// Write the browser's current Popmundo cookies to the login file (owner-only permissions).
export async function saveSession(ctx) {
  const cookies = (await ctx.cookies()).filter(c => c.domain.includes('popmundo'));
  if (cookies.length) fs.writeFileSync(AUTH_STATE, JSON.stringify({ cookies }, null, 2), { mode: 0o600 });
}

// The extension's developer debug panel lists real character names and ids: never capture it.
export async function hideDebugPanel(page) {
  await page.addStyleTag({ content: '#pm-debug-host{display:none !important}' });
}

const FAKE_NAMES = ['Ava Sterling', 'Marco Delgado', 'Yuki Tanaka', 'Lena Fischer', 'Tom Becker', 'Nora Quinn',
  'Leo Marsh', 'Iris Bell', 'Owen Pike', 'Mia Rossi', 'Sam Okafor', 'Zoe Hart'];

// Replace the text of every link to a character profile (/Character/<id>) in `scope` with a
// fake name. Menu links such as /Character/Relations/<id> are left alone.
export async function anonymizeCharacters(page, scope = 'body') {
  await page.evaluate(({ scope, names }) => {
    const links = [...(document.querySelector(scope)?.querySelectorAll('a[href*="/Character/"]') ?? [])]
      .filter(a => /\/World\/Popmundo\.aspx\/Character\/\d+\/?$/.test(new URL(a.href, location.href).pathname));
    const byId = new Map();
    links.forEach(a => {
      if (!a.textContent.trim()) return;
      const id = a.pathname.match(/(\d+)\/?$/)[1];
      if (!byId.has(id)) byId.set(id, names[byId.size % names.length]); // same character, same fake name
      a.textContent = byId.get(id);
    });
  }, { scope, names: FAKE_NAMES });
}
