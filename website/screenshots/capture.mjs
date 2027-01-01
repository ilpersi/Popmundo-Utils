// Capture raw screenshots of one feature, with the real extension loaded, and record the
// positions of the elements the infographic points at.
//
//   node capture.mjs <feature> [--lang en|pt_BR|tr|all] [--shot <name>]   mock page (fixtures/)
//   node capture.mjs <feature> --live [--lang ...]                         real game
//
// <feature> can be a comma-separated list (always-on,tv-appearances): one browser and one game
// language switch then serve every shot of every feature listed.
//
// A shot with `extensionPage` (a path inside the extension, such as options/options.html)
// opens that page of the real extension. It needs no game, no fixture and no --live.
// A shot with `acts: '<flag>'` acts in the game (for example a real Mass Interact run). It only
// runs when that flag is given (--run), so a plain capture never acts.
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
import { withGameLanguage, GAME_LANG } from './lib/game-language.mjs';

const { flag, opt, positional } = parseArgs();
const features = (positional[0] ?? '').split(',').filter(Boolean);
if (!features.length || features.some(f => !fs.existsSync(path.join(HERE, 'features', `${f}.mjs`)))) {
  const all = fs.readdirSync(path.join(HERE, 'features')).map(f => f.replace(/\.mjs$/, ''));
  console.error(`Usage: node capture.mjs <feature> [--live] [--lang ...]\nFeatures: ${all.join(', ')}`);
  process.exit(1);
}
const live = flag('live');
const langs = langsFromArgs(opt);
const shots = [];
for (const feature of features) {
  const { default: mod } = await import(`./features/${feature}.mjs`);
  for (const [name, shot] of Object.entries(mod.shots)) {
    if (opt('shot') && !opt('shot').split(',').includes(name)) continue;
    // A shot that acts in the game names the flag it needs (`acts: 'run'`): without it, it is skipped.
    if (shot.acts && !flag(shot.acts)) { console.log(`  ${feature}/${name}: acts in the game, skipped (add --${shot.acts})`); continue; }
    shots.push([feature, name, shot]);
  }
}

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
    const failed = [];
    for (const [feature, name, shot] of shots) try {
      const info = live ? ctxInfo : { charId: shot.mock?.charId ?? '1234', host: 'www.popmundo.com' };
      const ext = shot.extensionPage;
      // `url` may be async and may use the page (for example to look up your city first).
      const url = ext ? `chrome-extension://${extensionId}/${ext}` : await shot.url(info, page);
      if (!live && !ext) {
        if (!shot.mock?.fixture) { console.log(`  ${lang}/${name}: no mock fixture, skipped`); continue; }
        const body = fs.readFileSync(path.join(HERE, 'fixtures', shot.mock.fixture), 'utf8');
        await page.context().unrouteAll();
        await page.context().route('https://*.popmundo.com/**', r =>
          r.request().url() === url ? r.fulfill({ contentType: 'text/html', body }) : r.fulfill({ status: 204, body: '' }));
      }
      // Options the shot needs, set in this throwaway profile only (never in your own browser).
      if (shot.storage) await sw.evaluate(s => chrome.storage.sync.set(s), shot.storage);
      // The options page shows the Mass Interact groups in the game's language, as last seen on a game
      // page. Without the game, tell it the language of the picture.
      if (ext && !live) await sw.evaluate(id => chrome.storage.local.set({ game_language_last: { id, name: '' } }), Number(GAME_LANG[lang]));
      await page.goto(url);
      // `ready` is a selector, or a function of the language for a text the extension translates.
      const ready = typeof shot.ready === 'function' ? shot.ready({ lang }) : shot.ready;
      try { await page.waitForSelector(ready, { timeout: 60000 }); }
      catch { throw new Error(`${lang}/${name}: ${shot.notReady ?? 'the extension did not show up'}`); }
      // The log level is set to Error at launch, so there should be no debug panel at all.
      if (await page.locator('#pm-debug-host').count()) console.log(`  ${lang}/${name}: WARNING: debug panel present (hidden)`);
      await hideDebugPanel(page);

      const state = await shot.prepare?.({ page, live, lang, opt, flag, onRestore, sw, info }) ?? {};
      if (live && !flag('no-anonymize')) await anonymizeCharacters(page);
      await page.evaluate(() => scrollTo(0, 0));
      const { clip, targets } = await shot.measure({ page, live, lang, info }, state);

      const dir = path.join(OUT, feature, lang);
      fs.mkdirSync(dir, { recursive: true });
      // fullPage: false for shots of fixed elements (such as a bar at the bottom of the window).
      await page.screenshot({ path: path.join(dir, `${name}.raw.png`), fullPage: shot.fullPage ?? true, clip });
      // `live` means "real, may be published": the live game, or a real extension page.
      fs.writeFileSync(path.join(dir, `${name}.boxes.json`),
        JSON.stringify({ meta: { width: clip.width, height: clip.height, live: live || !!ext, lang }, targets: relativeTo(clip, targets) }, null, 2));
      console.log(`  ${lang}/${name}: ${clip.width}x${clip.height}`);

    } catch (e) {
      // One shot failing does not stop the others; the run still ends with an error.
      console.error(`  ${lang}/${name}: FAILED: ${e.message.split('\n')[0]}`);
      failed.push(`${feature}/${name}`);
      // For a closer look: the whole error and the page as it was. out/ is never committed.
      const dir = path.join(OUT, feature, lang);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${name}.failed.txt`), String(e.stack ?? e));
      await page.screenshot({ path: path.join(dir, `${name}.failed.png`), fullPage: true }).catch(() => {});
    } finally {
      // Undo any change made only for the picture before the next shot.
      while (restores.length) await restores.shift()().catch(e => console.error('  restore failed:', e.message));
    }
    if (failed.length) throw new Error(`${failed.length} shot(s) failed: ${failed.join(', ')}`);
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

console.log(`${live ? 'Live' : 'Mock'} capture: ${features.join(', ')} [${langs.join(', ')}]`);
if (live) {
  // Switches the game's language for each docs language and puts the original back each time.
  await withGameLanguage(ctxInfo, langs, captureLang);
} else {
  for (const lang of langs) await captureLang(lang);
}
