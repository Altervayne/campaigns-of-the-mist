// -- React Imports --
import { useCallback, useEffect, useRef, useState } from 'react';

// -- Map Data Layer Imports --
import { getMapTileBlob } from '@/lib/maps/mapTileRepository';

/*
 * Loads full-res tiles for the tiled render path: an IndexedDB get per tile key, turned into an object-URL
 * for an `<img>`, LRU-capped with revoke-on-evict so the browser owns decode/eviction and no bitmap ever
 * lands in React state. `request` fetches the currently-visible keys (skipping loaded/in-flight ones);
 * `getUrl` reads a resolved url. A `version` counter bumps as urls arrive so the render layer re-renders
 * and mounts newly-ready tiles. Every url is revoked on evict and on unmount.
 */

/** Mounted-tile budget; comfortably above any single viewport's visible count, so panning rarely evicts a live tile. */
const LRU_CAP = 256;

export interface MapTileLoader {
   /** Fetches any of `keys` not already loaded or loading. */
   request: (keys: string[]) => void;
   /** The object-URL for `key`, or `undefined` when not yet loaded. */
   getUrl: (key: string) => string | undefined;
   /** Bumps as tiles resolve; a render dependency so the layer re-renders on arrival. */
   version: number;
}

export function useMapTileLoader(): MapTileLoader {
   // key -> object-URL, most-recently-touched last (Map preserves insertion order).
   const urls = useRef(new Map<string, string>());
   const inFlight = useRef(new Set<string>());
   const [version, setVersion] = useState(0);

   const evictIfNeeded = useCallback(() => {
      while (urls.current.size > LRU_CAP) {
         const oldest = urls.current.keys().next().value as string | undefined;
         if (oldest === undefined) break;
         const url = urls.current.get(oldest);
         if (url) URL.revokeObjectURL(url);
         urls.current.delete(oldest);
      }
   }, []);

   const request = useCallback((keys: string[]) => {
      for (const key of keys) {
         if (urls.current.has(key) || inFlight.current.has(key)) continue;
         inFlight.current.add(key);
         void getMapTileBlob(key).then((blob) => {
            inFlight.current.delete(key);
            if (!blob) return;
            urls.current.set(key, URL.createObjectURL(blob));
            evictIfNeeded();
            setVersion((v) => v + 1);
         });
      }
   }, [evictIfNeeded]);

   const getUrl = useCallback((key: string) => {
      const url = urls.current.get(key);
      if (url) {
         // Touch: re-insert so recently-used keys sort to the back and survive eviction.
         urls.current.delete(key);
         urls.current.set(key, url);
      }
      return url;
   }, []);

   // Revoke every outstanding url on unmount.
   useEffect(() => {
      const map = urls.current;
      return () => {
         for (const url of map.values()) URL.revokeObjectURL(url);
         map.clear();
      };
   }, []);

   return { request, getUrl, version };
}
