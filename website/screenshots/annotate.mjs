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
// screenshot, numbered steps) with text sized to stay readable after that scaling.
import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { HERE, OUT, ASSETS, REPO, LANGS, parseArgs, langsFromArgs } from './lib/config.mjs';
import { msg, resolve, escapeHtml } from './lib/i18n.mjs';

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
const SIDE = 44;         // room beside the screenshot for badges
const BADGE = 34, RING_PAD = 3;

// A spec text is either one string for every language or { en, pt_BR, tr }.
const pick = (v, lang) => typeof v === 'string' ? v : v?.[lang] ?? (() => { throw new Error(`Missing ${lang} text in ${feature} spec`); })();
const plain = (lang, text) => text.replace(/\{msg:([A-Za-z0-9_]+)\}/g, (_, k) => msg(lang, k));

function render(lang, shotName, s, captured, shotUri) {
  const W = Math.round(captured.meta.width), H = Math.round(captured.meta.height);
  const width = W + SIDE * 2 + PAD * 2;
  const scale = DISPLAY_W / width;                      // how much the docs page shrinks the image
  const fs_ = px => Math.round(px / scale);             // CSS size that shows as `px` on the page
  const marks = s.steps.map((st, i) => {
    const b = captured.targets[st.target];
    if (!b) throw new Error(`${feature}/${shotName}: no box for target "${st.target}"`);
    const r = { x: b.x - RING_PAD, y: b.y - RING_PAD, w: b.w + RING_PAD * 2, h: b.h + RING_PAD * 2 };
    const side = st.badgeSide ?? 'left';
    const cx = side === 'left' ? r.x - BADGE / 2 - 6 : side === 'right' ? r.x + r.w + BADGE / 2 + 6 : r.x + r.w / 2;
    const cy = side === 'top' ? r.y - BADGE / 2 - 4 : side === 'bottom' ? r.y + r.h + BADGE / 2 + 4 : r.y + r.h / 2;
    return `<div class="ring" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>
      <div class="badge" style="left:${cx - BADGE / 2}px;top:${cy - BADGE / 2}px">${i + 1}</div>`;
  }).join('');
  const steps = s.steps.map((st, i) => `<li><span class="badge n">${i + 1}</span><p>${resolve(lang, escapeHtml(pick(st.text, lang)))}</p></li>`).join('');
  const tip = s.tip ? `<div class="tip">${resolve(lang, escapeHtml(pick(s.tip, lang)))}</div>` : '';

  return `<!DOCTYPE html><html lang="${LANGS[lang].browser}"><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
body{margin:0;width:${width}px;padding:${PAD}px;font-family:"Lucida Grande",Verdana,sans-serif;color:#000;
 background:#63767f radial-gradient(ellipse at top,#71848d,#5a6c74 70%)}
.card{background:#eee;border-radius:9px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,.3)}
.bar{padding:${fs_(6)}px ${fs_(10)}px;color:#fff;background:#56686f linear-gradient(#6b7e86,#4d5e65);
 display:flex;align-items:center;justify-content:space-between;gap:16px}
.bar h1{margin:0;font-size:${fs_(17)}px}
.bar .kicker{font-size:${fs_(11.5)}px;opacity:.9;display:flex;align-items:center;gap:8px}
.bar img{width:${fs_(16)}px;height:${fs_(16)}px}
.stage{position:relative;width:${W}px;height:${H}px;margin:${PAD}px ${SIDE}px}
.stage>img{display:block;width:${W}px;height:${H}px;border-radius:7px;box-shadow:0 0 0 1px #9aa7ad,0 4px 14px rgba(0,0,0,.25)}
.ring{position:absolute;border:4px solid #ffcc00;border-radius:7px;box-shadow:0 0 0 2px #1a1a1a,inset 0 0 0 2px #1a1a1a}
.badge{position:absolute;width:${BADGE}px;height:${BADGE}px;border-radius:50%;background:#ffcc00;color:#1a1a1a;
 font-weight:bold;font-size:18px;display:flex;align-items:center;justify-content:center;
 box-shadow:0 0 0 2px #1a1a1a,0 2px 6px rgba(0,0,0,.4)}
ol{list-style:none;margin:0;padding:0 ${fs_(10)}px ${fs_(8)}px}
li{display:flex;align-items:center;gap:${fs_(9)}px;padding:${fs_(6)}px 0}
li+li{border-top:1px solid #d6d6d6}
.n{position:static;flex:none;width:${fs_(24)}px;height:${fs_(24)}px;font-size:${fs_(13)}px}
li p{margin:0;font-size:${fs_(13.5)}px;line-height:1.4}
li b{color:#09639a}
.tip{margin:0 ${fs_(10)}px ${fs_(10)}px;border-radius:7px;background:#fff2bf;border:1px solid #e6b800;
 padding:${fs_(6)}px ${fs_(9)}px;font-size:${fs_(12.5)}px;line-height:1.4}
</style></head><body><div class="card">
<div class="bar"><h1>${escapeHtml(plain(lang, pick(s.title, lang)))}</h1>
 <span class="kicker">${escapeHtml(pick(s.kicker, lang))} · <img src="${icon}" alt="">Popmundo Utils</span></div>
<div class="stage"><img src="${shotUri}" alt="">${marks}</div>
<ol>${steps}</ol>${tip}
</div></body></html>`;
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
      const width = Math.round(captured.meta.width) + SIDE * 2 + PAD * 2;
      const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width, height: 600 } });
      await page.setContent(html);
      await page.waitForLoadState('load');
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
