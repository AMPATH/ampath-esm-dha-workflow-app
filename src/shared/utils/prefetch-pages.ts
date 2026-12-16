/**
 * Each page (Registration, Triage, Billing…) is a separate code chunk that the browser only
 * downloads the first time the page is opened. Until it arrives the page area, header included,
 * is blank, which on a slow connection lasts seconds and makes the header look stale.
 *
 * Once the app has loaded, fetch the page chunks in the background, one at a time while the
 * browser is idle, so that switching pages renders at once. Webpack caches each import(), so the
 * page's own getAsyncLifecycle loader then resolves immediately.
 */

type Loader = () => Promise<unknown>;

/** Wait after start-up before prefetching, so the page being opened gets the bandwidth first. */
const START_DELAY_MS = 4000;

function whenIdle(fn: () => void) {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(fn, { timeout: 3000 });
  } else {
    setTimeout(fn, 200);
  }
}

/** Skip on data-saver or very slow connections: there, downloading unused pages costs the user. */
function shouldSkip(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection;
  return Boolean(connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType ?? ''));
}

export function prefetchPages(loaders: Loader[]) {
  if (shouldSkip()) {
    return;
  }
  const queue = [...loaders];
  const next = () => {
    const load = queue.shift();
    if (!load) {
      return;
    }
    // A failed prefetch is harmless: the page loads normally when opened.
    load()
      .catch(() => undefined)
      .finally(() => whenIdle(next));
  };
  setTimeout(() => whenIdle(next), START_DELAY_MS);
}
