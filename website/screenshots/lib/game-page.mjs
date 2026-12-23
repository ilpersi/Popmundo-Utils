// Helpers for shots of live game pages: find your own city, locale and band, and replace
// private text (band, song and place names) with made-up text before the screenshot.

const ids = new Map(); // host -> { city, locale, artist }, looked up once per run

// The ids of your current city and locale and of your band, read from your Character page.
export async function ownIds(page, host) {
  if (!ids.has(host)) {
    await page.goto(`https://${host}/World/Popmundo.aspx/Character`);
    ids.set(host, await page.evaluate(() => {
      const find = re => [...document.querySelectorAll('#ppm-content a')]
        .map(a => new URL(a.href, location.href).pathname.match(re)?.[1]).find(Boolean);
      return {
        city: find(/\/World\/Popmundo\.aspx\/City\/(\d+)$/),
        locale: find(/\/World\/Popmundo\.aspx\/Locale\/(\d+)$/),
        artist: find(/\/World\/Popmundo\.aspx\/Artist\/(\d+)$/),
      };
    }));
  }
  return ids.get(host);
}

export const gameUrl = (host, path) => `https://${host}/World/Popmundo.aspx/${path}`;

export const FAKE_BAND = 'The Night Owls';
export const FAKE_SONGS = ['Midnight Train', 'Paper Hearts', 'Neon Rain', 'Slow Burn', 'Golden Hour', 'Wild Roads',
  'Static Love', 'Blue Harbor', 'Echo Park', 'Silver Lining', 'Last Call', 'Open Skies'];
export const FAKE_PLACES = ['Sunny Loft', 'The Green Room', 'Harbor House', 'Velvet Lounge', 'Maple Cottage', 'Rooftop Club'];

// Set the text of each element matching `selector` (inside `scope`) to the next value of `values`.
export async function replaceText(page, selector, values, scope = 'body') {
  await page.evaluate(({ selector, values, scope }) => {
    [...(document.querySelector(scope)?.querySelectorAll(selector) ?? [])]
      .forEach((el, i) => { el.textContent = values[i % values.length]; });
  }, { selector, values, scope });
}

// Replace every occurrence of each real string in the text nodes of `scope` with its fake.
// Used for names that show up as plain text (not links), such as your band's name.
export async function replaceWords(page, pairs, scope = 'body') {
  await page.evaluate(({ pairs, scope }) => {
    const root = document.querySelector(scope);
    if (!root) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      for (const [real, fake] of pairs) if (real && n.nodeValue.includes(real)) n.nodeValue = n.nodeValue.split(real).join(fake);
    }
  }, { pairs, scope });
}

// Your band's name as the game shows it in the header of an Artist page (the heading next to
// the hidden id of the band).
export async function bandName(page) {
  return page.evaluate(() => (document.querySelector('#ppm-content .idTrigger > h2, #ppm-content .idTrigger h2')
    ?? document.querySelector('#ppm-content .box h1, #ppm-content .box h2'))?.textContent.trim());
}

export const FAKE_ME = { full: 'Alex Rivers', first: 'Alex', nick: 'The Owl' };

// On your own Character page: replace your name and nickname with made-up ones, hide your
// picture, your statement, your achievement badges and the box with your stats and money, and
// replace your band's name.
export async function scrubOwnCharacter(page) {
  const real = await page.evaluate(() => {
    const full = document.querySelector('select[name*="CurrentCharacter"] option[selected]')?.textContent.trim()
      ?? document.querySelector('.charPresBox h2')?.textContent.trim();
    const text = document.querySelector('.charPresBox .characterPresentation')?.textContent ?? '';
    return { full, nick: text.match(/"([^"]+)"/)?.[1], band: document.querySelector('.charPresBox a[href*="/Artist/"]')?.textContent.trim() };
  });
  if (!real.full) throw new Error('Could not find your character name on the page');
  await replaceWords(page, [[real.full, FAKE_ME.full], [real.nick, FAKE_ME.nick], [real.full.split(' ')[0], FAKE_ME.first], [real.band, FAKE_BAND]]);
  await page.evaluate(() => {
    for (const sel of ['.charPresBox .avatar', '.charPresBox .talkbox', '.charPresBox .characterAchievements', '.charMainHolder']) {
      document.querySelectorAll(sel).forEach(e => { e.style.display = 'none'; });
    }
    document.querySelectorAll('select[name*="CurrentCharacter"]').forEach(s => { s.style.visibility = 'hidden'; });
  });
}
