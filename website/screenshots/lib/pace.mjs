// Popmundo logs you out when it gets too many requests without pauses. The extension spaces
// its own requests with TimedFetch (common/utils.js: one at a time, 750 ms apart). The
// pipeline does the same for every browser it drives: pages, form posts and fetches to the
// game go out one by one, at least DELAY ms apart, shared by all browsers in this process.
// Images, styles and scripts are not delayed.
const DELAY = 1000; // a little more than TimedFetch, as the pipeline also loads whole pages
const PACED = new Set(['document', 'xhr', 'fetch']);

let queue = Promise.resolve();
let lastCall = 0;

// Waits for the next free slot. Also for page routes that fetch a game page themselves (a page
// route runs before the context route below, so it would skip the pause).
export function nextSlot() {
  const slot = queue.then(async () => {
    const wait = lastCall + DELAY - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastCall = Date.now();
  });
  queue = slot;
  return slot;
}

// Call once per browser context that talks to the live game.
export async function paceGameRequests(ctx) {
  await ctx.route('https://*.popmundo.com/**', async route => {
    if (PACED.has(route.request().resourceType())) await nextSlot();
    await route.continue();
  });
}
