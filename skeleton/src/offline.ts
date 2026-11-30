/**
 * Offline support for every page: registers the service worker the build
 * writes to the base root (`sw.js`, see `skeleton/pwa/`). Only in production
 * builds, so the dev server and the tests never run a worker. Registration
 * waits for the page load, so the first visit downloads the game before the
 * worker precaches the rest. Nothing is sent anywhere: the worker only caches
 * the app's own files.
 */

/** Register the offline service worker (production builds only). Safe to call on any page. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const scope = import.meta.env.BASE_URL;
  const register = (): void => {
    navigator.serviceWorker.register(`${scope}sw.js`, { scope, updateViaCache: 'none' }).catch(() => {
      // No worker (private mode, blocked storage): the app still runs online as before.
    });
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
