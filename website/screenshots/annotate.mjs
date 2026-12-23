// Turn raw captures into annotated "how to" infographics, styled like the game's default skin.
//
//   node annotate.mjs <feature> [--lang en|pt_BR|tr|all] [--shot <name>]
//
// Reads out/<feature>/<lang>/<shot>.raw.png + .boxes.json (from capture.mjs) and
// specs/<feature>.json, and writes ../src/assets/guides/<docs-lang>/<feature>-<shot>.png.
// Mock captures are written to out/<feature>/<lang>/<shot>.annotated.png instead, so they can
// never end up in the docs.
//
// Layout: the docs show images at most 720 px wide, so everything is in one column (title bar,
// screenshot, numbered steps) with every size set as the size it shows at on that page.
// Targets get a thin padded outline and a numbered badge placed where it covers the least of the
// screenshot (lib/marks.mjs). A step's optional "badgeSide" (left|right|top|bottom) forces the side.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { HERE, OUT, ASSETS, REPO, LANGS, parseArgs, langsFromArgs } from './lib/config.mjs';
import { msg, resolve, escapeHtml } from './lib/i18n.mjs';
import { placeMarks, ACCENT, INK } from './lib/marks.mjs';

const { opt, positional } = parseArgs();
const feature = positional[0];
const specFile = path.join(HERE, 'specs', `${feature}.json`);
if (!feature || !fs.existsSync(specFile)) { console.error('Usage: node annotate.mjs <feature> [--lang ...] [--shot <name>]'); process.exit(1); }
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const langs = langsFromArgs(opt);
const dataUri = p => 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
const icon = dataUri(path.join(REPO, 'icons/icon48-new.png'));

const DISPLAY_W = 720;   // Starlight's content width (--sl-content-width: 45rem)
const PAD = 24;          // outer padding
const SIDE = 40;         // margin beside the screenshot, where badges may go
const OUTLINE_PAD = 3.5; // gap between a target and its outline
// Frame width in CSS px. The docs page zooms a narrow image up to the column width; past
// MAX_ZOOM the frame gets wider instead and the screenshot sits centred in it, so a very narrow
// shot is not blown up.
const MAX_ZOOM = 1.25;
const frameWidth = W => Math.max(Math.round(DISPLAY_W / MAX_ZOOM), W + SIDE * 2 + PAD * 2);

// A spec text is either one string for every language or { en, pt_BR, tr }.
const pick = (v, lang) => typeof v === 'string' ? v : v?.[lang] ?? (() => { throw new Error(`Missing ${lang} text in ${feature} spec`); })();
const plain = (lang, text) => text.replace(/\{msg:([A-Za-z0-9_]+)\}/g, (_, k) => msg(lang, k));

function render(lang, shotName, spec, captured, shotUri) {
  // A step with `langs` is only for those languages (when the game page differs between them).
  // A step with `optional` is left out when the capture has no box for it (something the live
  // page did not show this time, such as the Autograph Collector's waiting line).
  const s = { ...spec, steps: spec.steps.filter(st => (!st.langs || st.langs.includes(lang)) && (!st.optional || captured.targets[st.target])) };
  const W = Math.round(captured.meta.width), H = Math.round(captured.meta.height);
  const width = frameWidth(W);
  const scale = DISPLAY_W / width;                      // how much the docs page shrinks the image
  const px = v => +(v / scale).toFixed(2);              // CSS size that shows as `v` px on the page
  const targets = s.steps.map(st => {
    const b = captured.targets[st.target];
    if (!b) throw new Error(`${feature}/${shotName}: no box for target "${st.target}"`);
    return { x: b.x - OUTLINE_PAD, y: b.y - OUTLINE_PAD, w: b.w + OUTLINE_PAD * 2, h: b.h + OUTLINE_PAD * 2, side: st.badgeSide };
  });
  const marks = { W, H, side: SIDE, r: px(11), stroke: px(2.5), radius: px(6), maxGap: px(75), fontSize: px(13), accent: ACCENT, ink: INK, targets };
  const steps = s.steps.map((st, i) => `<li><span class="num">${i + 1}</span><p>${resolve(lang, escapeHtml(pick(st.text, lang)))}</p></li>`).join('');
  const tip = s.tip ? `<div class="tip"><p>${resolve(lang, escapeHtml(pick(s.tip, lang)))}</p></div>` : '';

  return `<!DOCTYPE html><html lang="${LANGS[lang].browser}"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;width:${width}px;padding:${PAD}px;font-family:"Lucida Grande",Verdana,sans-serif;color:${INK};
 background:#63767f radial-gradient(ellipse at top,#71848d,#5a6c74 70%)}
.card{background:#eee;border-radius:${px(8)}px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.3)}
.bar{padding:${px(7)}px ${px(12)}px;color:#fff;background:#56686f linear-gradient(#6b7e86,#4d5e65);
 display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:2px 16px}
.bar h1{margin:0;font-size:${px(17)}px;letter-spacing:.01em}
.bar .kicker{font-size:${px(11.5)}px;opacity:.85;display:flex;align-items:center;gap:${px(6)}px;white-space:nowrap}
.bar img{width:${px(15)}px;height:${px(15)}px}
.stage{position:relative;width:${W}px;height:${H}px;margin:${PAD}px auto}
.stage>img{display:block;width:${W}px;height:${H}px;border-radius:${px(5)}px;box-shadow:0 0 0 1px #a3afb4,0 3px 10px rgba(0,0,0,.18)}
ol{list-style:none;margin:0;padding:0 ${px(12)}px ${px(4)}px}
li{display:flex;align-items:center;gap:${px(9)}px;padding:${px(7)}px 0}
li+li{border-top:1px solid #d9d9d9}
.num{flex:none;width:${px(22)}px;height:${px(22)}px;border-radius:50%;background:${ACCENT};color:${INK};
 font-weight:bold;font-size:${px(13)}px;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 ${px(1.5)}px ${INK}}
li p{margin:0;font-size:${px(14)}px;line-height:1.42}
li b,.tip b{color:#09639a}
.tip{margin:${px(4)}px ${px(12)}px ${px(12)}px;border-radius:${px(6)}px;background:#fff6d9;border:1px solid #f1d58a;
 border-left:${px(4)}px solid ${ACCENT};padding:${px(7)}px ${px(10)}px}
.tip p{margin:0;font-size:${px(13)}px;line-height:1.42}
</style></head><body><div class="card">
<div class="bar"><h1>${escapeHtml(plain(lang, pick(s.title, lang)))}</h1>
 <span class="kicker">${escapeHtml(pick(s.kicker, lang))} · <img src="${icon}" alt="">Popmundo Utils</span></div>
<div class="stage"><img id="shot" src="${shotUri}" alt=""></div>
<ol>${steps}</ol>${tip}
</div><script>window.MARKS=${JSON.stringify(marks)};(${placeMarks.toString()})();</script></body></html>`;
}

const browser = await chromium.launch();
try {
  for (const lang of langs) {
    for (const [shotName, s] of Object.entries(spec).filter(([n]) => !opt('shot') || n === opt('shot'))) {
      const dir = path.join(OUT, feature, lang);
      const boxesFile = path.join(dir, `${shotName}.boxes.json`);
      if (!fs.existsSync(boxesFile)) { console.log(`  ${lang}/${shotName}: not captured yet, skipped`); continue; }
      const captured = JSON.parse(fs.readFileSync(boxesFile, 'utf8'));
      const html = render(lang, shotName, s, captured, dataUri(path.join(dir, `${shotName}.raw.png`)));
      const width = frameWidth(Math.round(captured.meta.width));
      // A low viewport, so the full-page screenshot is as tall as the content and no taller.
      const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width, height: 100 } });
      await page.setContent(html);
      // The page places the badges itself (lib/marks.mjs) and then marks <body>.
      await page.waitForSelector('body[data-ready], body[data-error]', { timeout: 20000 });
      const placeError = await page.evaluate(() => document.body.dataset.error);
      if (placeError) throw new Error(`${feature}/${lang}/${shotName}: ${placeError}`);
      // Only live captures go into the docs. Mock ones stay in out/ for checking the layout.
      const outDir = captured.meta.live ? path.join(ASSETS, LANGS[lang].docs) : dir;
      fs.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, captured.meta.live ? `${feature}-${shotName}.png` : `${shotName}.annotated.png`);
      await page.screenshot({ path: file, fullPage: true });
      // Also keep a copy of the page source for debugging the layout.
      fs.writeFileSync(path.join(dir, `${shotName}.annotated.html`), html);
      await page.close();
      console.log(`  ${lang}/${shotName} -> ${path.relative(HERE, file)}${captured.meta.live ? '' : '  (MOCK capture: do not publish)'}`);
    }
  }
} finally {
  await browser.close();
}
