// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { reloadIntoLatestVersion } from './reloadIntoLatestVersion';

const reload = vi.fn();

/** Installs a fake service worker container whose waiting worker takes control when told to. */
function installContainer(registration: Record<string, unknown> | undefined): EventTarget {
   const container = Object.assign(new EventTarget(), { getRegistration: async () => registration });
   vi.stubGlobal('navigator', { serviceWorker: container });
   return container;
}

beforeEach(() => {
   reload.mockClear();
   vi.stubGlobal('window', { location: { reload } });
});
afterEach(() => {
   vi.useRealTimers();
   vi.unstubAllGlobals();
});

describe('reloadIntoLatestVersion', () => {
   it('activates a waiting version before reloading', async () => {
      const postMessage = vi.fn(() => {
         expect(reload).not.toHaveBeenCalled();
         container.dispatchEvent(new Event('controllerchange'));
      });
      const container = installContainer({ waiting: { postMessage } });

      await reloadIntoLatestVersion();

      expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
      expect(reload).toHaveBeenCalledTimes(1);
   });

   it('looks for a newer version, waits for its download and activates it', async () => {
      const postMessage = vi.fn(() => { container.dispatchEvent(new Event('controllerchange')); });
      const worker = Object.assign(new EventTarget(), { state: 'installing', postMessage });
      const registration: Record<string, unknown> = {
         waiting: null,
         installing: null,
         update: async () => {
            registration.installing = worker;
            setTimeout(() => {
               registration.installing = null;
               registration.waiting = worker;
               worker.state = 'installed';
               worker.dispatchEvent(new Event('statechange'));
            }, 5);
         },
      };
      const container = installContainer(registration);

      await reloadIntoLatestVersion();

      expect(postMessage).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledTimes(1);
   });

   it('still reloads when offline, unregistered or without service workers', async () => {
      installContainer({ waiting: null, installing: null, update: async () => { throw new TypeError('offline'); } });
      await reloadIntoLatestVersion();
      installContainer(undefined);
      await reloadIntoLatestVersion();
      vi.stubGlobal('navigator', {});
      await reloadIntoLatestVersion();

      expect(reload).toHaveBeenCalledTimes(3);
   });

   it('still reloads when the waiting version never takes over', async () => {
      vi.useFakeTimers();
      installContainer({ waiting: { postMessage: vi.fn() } });

      const done = reloadIntoLatestVersion();
      await vi.runAllTimersAsync();
      await done;

      expect(reload).toHaveBeenCalledTimes(1);
   });
});
