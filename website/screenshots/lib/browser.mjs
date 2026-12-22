// Launch Chromium with the unpacked extension, in a given UI language, from a fresh profile.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { HERE, REPO, AUTH_STATE, LANGS } from './config.mjs';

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
  // while the previous one still holds the profile lock, and that launch then hangs.
  fs.mkdirSync(path.join(HERE, '.profile'), { recursive: true });
  let profile, ctx;
  // A headed launch on macOS now and then starts Chromium but never connects to it: give each
  // attempt 30 seconds and try up to three times.
  for (let attempt = 1; !ctx; attempt++) {
    profile = fs.mkdtempSync(path.join(HERE, '.profile', `${lang}-`));
    try {
      ctx = await chromium.launchPersistentContext(profile, {
        ...launchOptions(lang), viewport, deviceScaleFactor: 2, locale: LANGS[lang].browser, timeout: 30000,
      });
    } catch (e) {
      fs.rmSync(profile, { recursive: true, force: true });
      if (attempt === 3 || e.name !== 'TimeoutError') throw e;
      console.log(`  (${lang}: browser launch timed out, retrying)`);
    }
  }
  const close = async () => { await ctx.close(); fs.rmSync(profile, { recursive: true, force: true }); };
  const sw = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const uiLang = await sw.evaluate(() => chrome.i18n.getUILanguage());
  if (!uiLang.toLowerCase().startsWith(LANGS[lang].browser.toLowerCase().slice(0, 2))) {
    await close();
    throw new Error(`Extension runs in "${uiLang}", expected "${LANGS[lang].browser}"`);
  }
  if (live) {
    if (!fs.existsSync(AUTH_STATE)) { await close(); throw new Error('No saved session. Run: npm run login'); }
    await ctx.addCookies(JSON.parse(fs.readFileSync(AUTH_STATE, 'utf8')).cookies);
  }
  for (const p of ctx.pages()) if (p.url().startsWith('chrome-error:')) await p.close();
  const page = ctx.pages()[0] ?? await ctx.newPage();
  return { ctx, page, extensionId: new URL(sw.url()).host, close };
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
