// -- React Imports --
import { useEffect } from 'react';

// -- Component Imports --
import { WORKSPACE_VIEWS } from '@/components/organisms/workspace/workspaceViews';

/**
 * Prefetches every deferred tab view once the app is idle after boot, so the first open of a
 * tab paints instantly instead of waiting 3-4s on a cold fetch of its chunk (CodeMirror is the heavy one).
 * `requestIdleCallback` so it never contends with boot; a `setTimeout` fallback for browsers without it
 * (Safari). Fire-and-forget - a failed prefetch just leaves the normal lazy-load to fetch on first open.
 */
export function usePrefetchTabChunks(): void {
   useEffect(() => {
      const prefetch = () => { for (const { load } of Object.values(WORKSPACE_VIEWS)) void load(); };
      const w = window as Window & {
         requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
         cancelIdleCallback?: (id: number) => void;
      };
      if (typeof w.requestIdleCallback === 'function') {
         const id = w.requestIdleCallback(prefetch, { timeout: 3000 });
         return () => w.cancelIdleCallback?.(id);
      }
      const id = window.setTimeout(prefetch, 1500);
      return () => window.clearTimeout(id);
   }, []);
}
