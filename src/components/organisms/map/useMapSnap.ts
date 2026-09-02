// -- React Imports --
import { useCallback, useMemo, useRef } from 'react';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Geometry Imports --
import { collectSnapTargets, snapWorldPoint, type SnapTarget } from '@/lib/maps/mapSnap';

/*
 * The gesture-side snapping controller. It snapshots the node's snap targets ONCE at gesture start (from the
 * store, not a reactive selector, so an in-flight move never rebuilds them) and snaps working world points
 * against that frozen set, publishing the caught target to the store for the on-map indicator. Snapping is on
 * by default; a caller passes the live pointer's `shiftKey` as `bypass` to skip it for that stroke.
 */

/** Screen-px radius within which the cursor snaps to a target (converted to world by dividing by zoom). */
const SNAP_SCREEN_PX = 10;

export interface MapSnapController {
   /** Snapshots the target set from the current node, dropping the shape `excludeId` (the one being edited). */
   begin: (excludeId?: string | null) => void;
   /** Snaps (x, y) unless `bypass`, publishing the indicator; returns the snapped point (or the input on a miss). */
   snap: (x: number, y: number, zoom: number, bypass: boolean) => { x: number; y: number };
   /** Clears the indicator marker but keeps the frozen target set (between the taps of a multi-click run). */
   clearIndicator: () => void;
   /** Drops the frozen target set and the indicator. Call on gesture end. */
   end: () => void;
}

export function useMapSnap(): MapSnapController {
   const { setSnapIndicator } = useMapActions();
   const targetsRef = useRef<SnapTarget[]>([]);

   const begin = useCallback((excludeId?: string | null) => {
      const state = useMapStore.getState();
      targetsRef.current = collectSnapTargets({
         measurements: state.map?.measurements ?? [],
         paths: state.map?.paths ?? [],
         pins: state.pins,
         excludeId: excludeId ?? null,
      });
   }, []);

   const snap = useCallback((x: number, y: number, zoom: number, bypass: boolean) => {
      if (bypass || targetsRef.current.length === 0) {
         setSnapIndicator(null);
         return { x, y };
      }
      const result = snapWorldPoint(x, y, targetsRef.current, SNAP_SCREEN_PX / zoom);
      setSnapIndicator(result);
      return result ? { x: result.x, y: result.y } : { x, y };
   }, [setSnapIndicator]);

   const clearIndicator = useCallback(() => setSnapIndicator(null), [setSnapIndicator]);

   const end = useCallback(() => {
      targetsRef.current = [];
      setSnapIndicator(null);
   }, [setSnapIndicator]);

   return useMemo(() => ({ begin, snap, clearIndicator, end }), [begin, snap, clearIndicator, end]);
}
