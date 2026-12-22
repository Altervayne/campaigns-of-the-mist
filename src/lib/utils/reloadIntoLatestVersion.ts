/*
 * Reloads the page into the newest version the browser can reach.
 *
 * A plain reload is served by the active service worker, which can be the very version being replaced, so a
 * waiting worker is activated first. Every wait is capped: offline or stalled, the page still reloads.
 */

/** How long a newly found version gets to finish downloading. */
const INSTALL_TIMEOUT_MS = 20_000;

/** How long to wait on a registration lookup, an update check or an activation. */
const STEP_TIMEOUT_MS = 5_000;

/** Resolves with the promise's value, or `undefined` when it fails or outlasts `ms`. */
function capped<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
   return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(undefined), ms);
      promise
         .then(resolve, () => resolve(undefined))
         .finally(() => clearTimeout(timer));
   });
}

/** Resolves once the installing worker has settled, whether it installed or was discarded. */
function installSettled(worker: ServiceWorker): Promise<void> {
   return new Promise((resolve) => {
      const check = () => { if (worker.state !== 'installing') resolve(); };
      worker.addEventListener('statechange', check);
      check();
   });
}

/** Activates the waiting service worker, looking for one first when none is known. */
async function activateWaitingWorker(container: ServiceWorkerContainer): Promise<void> {
   const registration = await capped(container.getRegistration(), STEP_TIMEOUT_MS);
   if (!registration) return;

   if (!registration.waiting) {
      if (!registration.installing) await capped(registration.update(), STEP_TIMEOUT_MS);
      if (registration.installing) await capped(installSettled(registration.installing), INSTALL_TIMEOUT_MS);
   }
   if (!registration.waiting) return;

   const takeover = new Promise<void>((resolve) => {
      container.addEventListener('controllerchange', () => resolve(), { once: true });
   });
   registration.waiting.postMessage({ type: 'SKIP_WAITING' });
   await capped(takeover, STEP_TIMEOUT_MS);
}

export async function reloadIntoLatestVersion(): Promise<void> {
   try {
      if (navigator.serviceWorker) await activateWaitingWorker(navigator.serviceWorker);
   } catch (error) {
      console.error('Could not activate the waiting version before reloading:', error);
   }
   window.location.reload();
}
