// Recovery from an outdated build after a deploy. Installed in main.js
// before the router starts, so a failure on the very first page (e.g. after a
// reload) is caught too.
//
// 1. A page asks for a file that no longer exists -> load the page in full.
// 2. Files are still missing right after that full load -> the tab is stuck
//    on a cached old build (an old service worker keeps serving the old
//    index.html): drop the service worker and the cached app files, reload.
//    Only app files are cached -- never API data -- so the sign-in stays.

const HARD_NAV_KEY = "hris-hard-nav";
const RESET_KEY = "hris-sw-reset";
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch/i;

const readTime = (key) => {
  try {
    return Number(sessionStorage.getItem(key) || 0);
  } catch {
    return 0;
  }
};
const writeTime = (key) => {
  try {
    sessionStorage.setItem(key, String(Date.now()));
    return true;
  } catch {
    return false;
  }
};

/** A full load to `path`, at most once per 10 s (no loops while offline). */
export function hardNavigate(path) {
  if (Date.now() - readTime(HARD_NAV_KEY) < 10_000) return false;
  if (!writeTime(HARD_NAV_KEY)) return false;
  window.location.assign(path);
  return true;
}

/** Drop the service worker + cached app files and reload, at most once per 5 minutes. */
export async function resetAndReload() {
  if (Date.now() - readTime(RESET_KEY) < 5 * 60_000) return;
  if (!writeTime(RESET_KEY)) return;
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch {
    /* best effort */
  }
  window.location.reload();
}

function onChunkError(path) {
  if (!navigator.onLine) return;
  const last = readTime(HARD_NAV_KEY);
  if (last && Date.now() - last < 60_000) resetAndReload();
  else hardNavigate(path);
}

export function installStaleBuildRecovery(router) {
  router.onError((error, to) => {
    if (CHUNK_ERROR.test(error?.message || "")) onChunkError(to.fullPath);
  });
  window.addEventListener("vite:preloadError", (event) => {
    if (!navigator.onLine) return;
    event.preventDefault();
    onChunkError(window.location.pathname + window.location.search);
  });
}
