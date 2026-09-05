// -- React Imports --
import { useEffect, useMemo, useState } from 'react';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';
import { useTagsStore } from '@/lib/stores/tagsStore';

// -- Tag Imports --
import { listAssignmentsForEntities } from '@/lib/tags/tagRepository';

/*
 * Resolves, once per map surface, the current node's POI/region -> tag membership and the legend's derived
 * views over it. The node's places (POI + region ids) are joined to their `mapLocation` tag ids in ONE bulk
 * query, re-read on node change and on any tag write (assignment or definition), so no per-marker
 * subscription is needed. The legend hides tags additively: a place carrying ANY hidden tag is excluded. In
 * hide mode a selection that becomes hidden (by tag, or a quick stamp whose type is dimmed) is cleared, so no
 * toolbar/window floats over a vanished element.
 */

/** Shared empty so an inactive filter never allocates. */
const EMPTY_EXCLUDED: ReadonlySet<string> = new Set<string>();

export interface MapTagMembership {
   /** Place ids (POI + region) excluded because they carry a hidden tag; empty when nothing is hidden. */
   excludedPlaceIds: ReadonlySet<string>;
   /** How an excluded/dimmed item renders: faded-but-interactive, or not rendered at all. */
   filterMode: 'dim' | 'hide';
}

/**
 * The raw place -> tag-ids join for the current node, plus the derived in-use tag id set (tags actually
 * applied to at least one place here). The shared primitive both the render layer and the legend read.
 */
export function useMapLocationMembership(): { membership: Map<string, Set<string>>; inUseTagIds: ReadonlySet<string> } {
   const pins = useMapStore((state) => state.pins);
   const regions = useMapStore((state) => state.regions);
   const nodeId = useMapStore((state) => state.nav.currentNodeId);
   const tagsRevision = useTagsStore((state) => state.revision);

   // The current node's places joined to their tag ids. Rebuilt on node change and on any tag write.
   const [membership, setMembership] = useState<Map<string, Set<string>>>(() => new Map());

   const placeIds = useMemo(() => {
      const poiIds = pins.filter((pin) => pin.kind === 'poi').map((pin) => pin.id);
      return [...poiIds, ...regions.map((region) => region.id)];
   }, [pins, regions]);
   // A stable key so the bulk read re-runs only when the id SET changes, not on every pin/region move.
   const placeKey = placeIds.join(',');

   useEffect(() => {
      const ids = placeKey ? placeKey.split(',') : [];
      // No places: leave the stale map be (nothing reads it - the derived views loop over an empty id set).
      if (ids.length === 0) return;
      let cancelled = false;
      void listAssignmentsForEntities('mapLocation', ids).then((rows) => {
         if (cancelled) return;
         const next = new Map<string, Set<string>>();
         for (const row of rows) {
            const bucket = next.get(row.entityId) ?? new Set<string>();
            bucket.add(row.tagId);
            next.set(row.entityId, bucket);
         }
         setMembership(next);
      });
      return () => { cancelled = true; };
   }, [placeKey, nodeId, tagsRevision]);

   // Tags applied to at least one CURRENT place (via placeIds, so a stale bucket never leaks a gone place's tag).
   const inUseTagIds = useMemo(() => {
      const ids = new Set<string>();
      for (const id of placeIds) {
         const bucket = membership.get(id);
         if (bucket) for (const tagId of bucket) ids.add(tagId);
      }
      return ids;
   }, [placeIds, membership]);

   return { membership, inUseTagIds };
}

export function useMapTagMembership(): MapTagMembership {
   const hiddenTagIds = useMapStore((state) => state.hiddenTagIds);
   const dimmedLegendKeys = useMapStore((state) => state.dimmedLegendKeys);
   const filterMode = useMapStore((state) => state.legendVisibilityMode);
   const pins = useMapStore((state) => state.pins);
   const { membership } = useMapLocationMembership();

   const excludedPlaceIds = useMemo(() => {
      if (hiddenTagIds.length === 0) return EMPTY_EXCLUDED;
      const hidden = new Set(hiddenTagIds);
      const excluded = new Set<string>();
      for (const [id, tags] of membership) {
         for (const tagId of tags) {
            if (hidden.has(tagId)) { excluded.add(id); break; }
         }
      }
      return excluded;
   }, [membership, hiddenTagIds]);

   // Hide mode: a hidden element must not keep a floating selection toolbar / detail window, so clear the
   // selected one (and close its window). A place hides by carrying a hidden tag; a quick stamp hides when
   // its legend type is dimmed. Only the selection is touched - dim mode never deselects.
   useEffect(() => {
      if (filterMode !== 'hide') return;
      const { selectedPinId, selectedRegionId, actions } = useMapStore.getState();
      if (selectedPinId) {
         const pin = pins.find((entry) => entry.id === selectedPinId);
         const hidden = excludedPlaceIds.has(selectedPinId) || (pin?.kind === 'quick' && dimmedLegendKeys.includes(pin.legendKey));
         if (hidden) {
            actions.selectPin(null);
            actions.closePlace('poi', selectedPinId);
         }
      } else if (selectedRegionId && excludedPlaceIds.has(selectedRegionId)) {
         actions.selectRegion(null);
         actions.closePlace('region', selectedRegionId);
      }
   }, [filterMode, excludedPlaceIds, dimmedLegendKeys, pins]);

   return { excludedPlaceIds, filterMode };
}
