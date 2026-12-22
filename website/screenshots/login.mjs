// One-time manual login. Opens a visible Chromium (with the extension). Log in by hand.
// Cookies (including session cookies, which Chromium would otherwise drop on quit) are saved
// to .auth-state.json every couple of seconds while the window is open. Quit the browser when done.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { execFile } from 'child_process';
import { HERE, REPO, AUTH_STATE } from './lib/config.mjs';

const ext = REPO;
const profile = path.join(HERE, '.login-profile');
fs.rmSync(profile, { recursive: true, force: true });
const ctx = await chromium.launchPersistentContext(profile, {
  channel: 'chromium', headless: false, viewport: null,
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});
const page = ctx.pages()[0] ?? await ctx.newPage();
await page.goto('https://www.popmundo.com/');
await page.bringToFront();
if (process.platform === 'darwin') {
  // macOS often leaves the new browser window behind the current app: bring it to the front
  execFile('osascript', ['-e', 'tell application "Google Chrome for Testing" to activate'], () => {});
}
console.log('Log in in the opened window. Quit the browser (Cmd+Q) when done.');

let closed = false;
ctx.on('close', () => { closed = true; });
let lastCount = 0;
while (!closed) {
  await new Promise(r => setTimeout(r, 2000));
  try {
    const cookies = (await ctx.cookies()).filter(c => c.domain.includes('popmundo'));
    if (cookies.length) { fs.writeFileSync(AUTH_STATE, JSON.stringify({ cookies }, null, 2), { mode: 0o600 }); lastCount = cookies.length; }
  } catch { /* browser closing */ }
}
fs.rmSync(profile, { recursive: true, force: true });
console.log(`Saved ${lastCount} cookies to .auth-state.json`);
