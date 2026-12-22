// Capture raw screenshots of one feature, with the real extension loaded, and record the
// positions of the elements the infographic points at.
//
//   node capture.mjs <feature> [--lang en|pt_BR|tr|all] [--shot <name>]   mock page (fixtures/)
//   node capture.mjs <feature> --live [--lang ...]                         real game
//
// A shot with `extensionPage` (a path inside the extension, such as options/options.html)
// opens that page of the real extension. It needs no game, no fixture and no --live.
// A shot with `storage` sets those extension options in the throwaway profile before the page
// opens (for example to turn on a feature that is off by default).
//
// Live mode reads the character id and server from the environment (never from a file in git):
//   POPMUNDO_CHAR_ID=<id> POPMUNDO_HOST=<host> node capture.mjs <feature> --live
// (--char <id> and --host <host> work too). It uses the session saved by `npm run login`.
// --no-anonymize keeps real character names: only for checking, never for images you publish.
//
// Output: out/<feature>/<lang>/<shot>.raw.png and <shot>.boxes.json
import path from 'path';
import fs from 'fs';
import { HERE, OUT, LANGS, parseArgs, langsFromArgs } from './lib/config.mjs';
import { launch, hideDebugPanel, anonymizeCharacters } from './lib/browser.mjs';
import { relativeTo } from './lib/measure.mjs';
import { withGameLanguage } from './lib/game-language.mjs';

const { flag, opt, positional } = parseArgs();
const feature = positional[0];
if (!feature || !fs.existsSync(path.join(HERE, 'features', `${feature}.mjs`))) {
  const all = fs.readdirSync(path.join(HERE, 'features')).map(f => f.replace(/\.mjs$/, ''));
  console.error(`Usage: node capture.mjs <feature> [--live] [--lang ...]\nFeatures: ${all.join(', ')}`);
  process.exit(1);
}
const live = flag('live');
const langs = langsFromArgs(opt);
const { default: mod } = await import(`./features/${feature}.mjs`);
const shots = Object.entries(mod.shots).filter(([name]) => !opt('shot') || name === opt('shot'));

let ctxInfo;
if (live) {
  const charId = opt('char', process.env.POPMUNDO_CHAR_ID);
  const host = opt('host', process.env.POPMUNDO_HOST ?? 'www.popmundo.com');
  if (!/^\d+$/.test(charId ?? '')) { console.error('Live mode needs POPMUNDO_CHAR_ID (or --char <id>)'); process.exit(1); }
  if (!/^[a-z0-9.-]+\.popmundo\.com$/.test(host)) { console.error(`Not a Popmundo host: ${host}`); process.exit(1); }
  ctxInfo = { charId, host };
}

async function captureLang(lang, gameLang) {
  const { page, sw, close, extensionId } = await launch({ lang, live });
  const restores = [];
  const onRestore = fn => restores.unshift(fn); // undo in reverse order
  try {
    if (gameLang) await gameLang.enter(page);
    for (const [name, shot] of shots) {
      const info = live ? ctxInfo : { charId: shot.mock?.charId ?? '1234', host: 'www.popmundo.com' };
      const ext = shot.extensionPage;
      const url = ext ? `chrome-extension://${extensionId}/${ext}` : shot.url(info);
      if (!live && !ext) {
        if (!shot.mock?.fixture) { console.log(`  ${lang}/${name}: no mock fixture, skipped`); continue; }
        const body = fs.readFileSync(path.join(HERE, 'fixtures', shot.mock.fixture), 'utf8');
        await page.context().unrouteAll();
        await page.context().route('https://*.popmundo.com/**', r =>
          r.request().url() === url ? r.fulfill({ contentType: 'text/html', body }) : r.fulfill({ status: 204, body: '' }));
      }
      // Options the shot needs, set in this throwaway profile only (never in your own browser).
      if (shot.storage) await sw.evaluate(s => chrome.storage.sync.set(s), shot.storage);
      await page.goto(url);
      try { await page.waitForSelector(shot.ready, { timeout: 20000 }); }
      catch { throw new Error(`${lang}/${name}: ${shot.notReady ?? 'the extension did not show up'}`); }
      // The log level is set to Error at launch, so there should be no debug panel at all.
      if (await page.locator('#pm-debug-host').count()) console.log(`  ${lang}/${name}: WARNING: debug panel present (hidden)`);
      await hideDebugPanel(page);

      const state = await shot.prepare?.({ page, live, lang, opt, flag, onRestore }) ?? {};
      if (live && !flag('no-anonymize')) await anonymizeCharacters(page);
      await page.evaluate(() => scrollTo(0, 0));
      const { clip, targets } = await shot.measure({ page, live, lang }, state);

      const dir = path.join(OUT, feature, lang);
      fs.mkdirSync(dir, { recursive: true });
      // fullPage: false for shots of fixed elements (such as a bar at the bottom of the window).
      await page.screenshot({ path: path.join(dir, `${name}.raw.png`), fullPage: shot.fullPage ?? true, clip });
      // `live` means "real, may be published": the live game, or a real extension page.
      fs.writeFileSync(path.join(dir, `${name}.boxes.json`),
        JSON.stringify({ meta: { width: clip.width, height: clip.height, live: live || !!ext, lang }, targets: relativeTo(clip, targets) }, null, 2));
      console.log(`  ${lang}/${name}: ${clip.width}x${clip.height}`);

      // Undo any change made only for the picture before the next shot.
      while (restores.length) await restores.shift()().catch(e => console.error('  restore failed:', e.message));
    }
  } catch (e) {
    // Print it now: an error while putting the language back would otherwise hide it.
    console.error(`  ${lang}: capture failed: ${e.message}`);
    throw e;
  } finally {
    while (restores.length) await restores.shift()().catch(e => console.error('  restore failed:', e.message));
    try { if (gameLang) await gameLang.leave(page); }
    finally { await close(); }
  }
}

console.log(`${live ? 'Live' : 'Mock'} capture: ${feature} [${langs.join(', ')}]`);
if (live) {
  // Switches the game's language for each docs language and puts the original back each time.
  await withGameLanguage(ctxInfo, langs, captureLang);
} else {
  for (const lang of langs) await captureLang(lang);
}
