// -- Map Data Layer Imports --
import { getMap, putMapNode, updateAssembly, updateMeasurements, updatePaths, updateRootLegend, renameMap } from './mapRepository';
import { putRegionRow, updateRegion } from './mapRegionRepository';
import { deletePin, deletePinRow, deleteQuickPinTypeCascade, listQuickPinsByLegendKey, patchPin, putPinRow, restorePin, restoreQuickPinType, swapPinRow } from './mapPinRepository';
import { collectSubtreeMapIds, deleteRegionAndChild, restoreRegionSubtree, snapshotRegionSubtree, type RegionSubtreeSnapshot } from './mapCascade';
import { listAssignmentsForEntities } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { Command } from '@/lib/history/commandEngine';
import type { MapAssembly, MapMeasurement, MapNode, MapPath, MapPin, MapPoi, MapQuickPin, MapRegion, QuickPinType } from '@/lib/types/map';
import type { TagAssignmentRecord } from '@/lib/tags/tagRecords';

/*
 * Reversible map operations for the shared command engine. Each command captures only the inverse delta
 * it needs and mutates through the map repositories - pure persistence logic, no React, no store. Commands
 * revert by id, so they land correctly regardless of the current viewport or navigation depth.
 *
 * Node FIELDS (paths / measurements / assembly / legend) live inline on the `maps` row and are small, so
 * their commands snapshot the whole array/value before and after. Region and pin ROWS are separate tables,
 * patched by field-set. Reversible CREATES capture their freshly minted rows verbatim so redo re-puts the
 * same ids (the row is minted by the action before the command runs; do() re-puts it idempotently).
 */

// ==================
//  Node-field commands (whole-value snapshot)
// ==================

/** The inline node fields a whole-value command can snapshot, with the repository writer for each. */
interface NodeFieldValues {
   paths: MapPath[];
   measurements: MapMeasurement[];
   assembly: MapAssembly;
   legend: QuickPinType[];
}

const NODE_FIELD_WRITERS: { [K in keyof NodeFieldValues]: (id: string, value: NodeFieldValues[K]) => Promise<void> } = {
   paths: updatePaths,
   measurements: updateMeasurements,
   assembly: updateAssembly,
   legend: updateRootLegend,
};

/**
 * Snapshot a whole inline node field before/after an edit. Covers path, measurement, assembly-layer, and
 * legend edits: `do()` writes `after`, `undo()` writes `before`. `nodeId` is the ROOT for `legend` (the one
 * node that holds it), the displayed node otherwise. Re-running `do()` rewrites the same `after`, so redo is
 * id-stable for the ids inside the value.
 */
export function createNodeFieldCommand<K extends keyof NodeFieldValues>(
   nodeId: string,
   field: K,
   before: NodeFieldValues[K],
   after: NodeFieldValues[K],
): Command {
   const write = NODE_FIELD_WRITERS[field] as (id: string, value: NodeFieldValues[K]) => Promise<void>;
   return {
      label: `map-${field}`,
      async do() {
         await write(nodeId, after);
      },
      async undo() {
         await write(nodeId, before);
      },
   };
}

// ==================
//  Region-row commands
// ==================

/** The region fields a row command patches (move carries `transform`; detail carries the styled fields). */
type RegionPatch = Partial<Pick<MapRegion, 'label' | 'body' | 'coverAssetHash' | 'color' | 'texture' | 'textureScale' | 'shape' | 'transform'>>;

/** A region label IS its child map's name; a detail edit that changes the label carries the child rename to revert together. */
export interface RegionChildRename {
   childMapId: string;
   before: string;
   after: string;
}

/**
 * Patch a region row, optionally renaming its child map in the same step. Covers the move-drag commit
 * (`{transform}`, coalescible) and a detail edit (the styled fields, plus the child rename when the label
 * changed). Coalescible commands keep their original `before` and adopt the latest `after`.
 */
class RegionRowCommand implements Command {
   readonly label = 'map-region-row';
   readonly coalesceKey?: string;
   private readonly id: string;
   private readonly before: RegionPatch;
   /** Public so a coalescing merge can adopt a later command's target patch. */
   after: RegionPatch;
   private readonly childRename?: RegionChildRename;

   constructor(id: string, before: RegionPatch, after: RegionPatch, opts?: { coalesceKey?: string; childRename?: RegionChildRename }) {
      this.id = id;
      this.before = before;
      this.after = after;
      this.coalesceKey = opts?.coalesceKey;
      this.childRename = opts?.childRename;
   }

   async do(): Promise<void> {
      await updateRegion(this.id, this.after);
      if (this.childRename) await renameMap(this.childRename.childMapId, this.childRename.after);
   }

   async undo(): Promise<void> {
      await updateRegion(this.id, this.before);
      if (this.childRename) await renameMap(this.childRename.childMapId, this.childRename.before);
   }

   mergeCoalesced(next: Command): void {
      if (next instanceof RegionRowCommand) this.after = next.after;
   }
}

/** Patch a region row (move-drag commit or a detail edit); see {@link RegionRowCommand}. */
export function createRegionRowCommand(id: string, before: RegionPatch, after: RegionPatch, opts?: { coalesceKey?: string; childRename?: RegionChildRename }): Command {
   return new RegionRowCommand(id, before, after, opts);
}

// ==================
//  Pin-row commands
// ==================

/**
 * Patch a pin row. Covers the move-drag commit (`{x, y}`, coalescible) and a POI detail edit (the editable
 * field-set). Coalescible commands keep their original `before` and adopt the latest `after`.
 */
class PinRowCommand implements Command {
   readonly label = 'map-pin-row';
   readonly coalesceKey?: string;
   private readonly id: string;
   private readonly before: Partial<MapPin>;
   /** Public so a coalescing merge can adopt a later command's target patch. */
   after: Partial<MapPin>;

   constructor(id: string, before: Partial<MapPin>, after: Partial<MapPin>, opts?: { coalesceKey?: string }) {
      this.id = id;
      this.before = before;
      this.after = after;
      this.coalesceKey = opts?.coalesceKey;
   }

   async do(): Promise<void> {
      await patchPin(this.id, this.after);
   }

   async undo(): Promise<void> {
      await patchPin(this.id, this.before);
   }

   mergeCoalesced(next: Command): void {
      if (next instanceof PinRowCommand) this.after = next.after;
   }
}

/** Patch a pin row (move-drag commit or a POI detail edit); see {@link PinRowCommand}. */
export function createPinRowCommand(id: string, before: Partial<MapPin>, after: Partial<MapPin>, opts?: { coalesceKey?: string }): Command {
   return new PinRowCommand(id, before, after, opts);
}

// ==================
//  Reversible creates (verbatim, id-stable)
// ==================

/**
 * Add a pin (POI or quick stamp). The row was minted (and persisted) by the action; this captures it
 * verbatim so `do()` re-puts it idempotently on redo (id-stable) and `undo()` deletes it by id.
 */
export function createAddPinCommand(pin: MapPin): Command {
   return {
      label: 'map-add-pin',
      async do() {
         await putPinRow(pin);
      },
      async undo() {
         await deletePinRow(pin.id);
      },
   };
}

/**
 * Create a region and its empty child node as one step. Symmetric with a region delete so a created region
 * that was later entered and populated undoes cleanly (no orphaned descendants): `undo()` snapshots the
 * CURRENT (possibly populated) subtree, then cascade-deletes it; `redo()` restores that snapshot verbatim
 * (id-stable). The first `do()` re-puts the freshly-minted rows the action already persisted (idempotent).
 */
class AddRegionCommand implements Command {
   readonly label = 'map-add-region';
   private readonly region: MapRegion;
   private readonly child: MapNode;
   /** The captured subtree from the latest undo, restored on redo. Null until the first undo. */
   private snapshot: RegionSubtreeSnapshot | null = null;

   constructor(region: MapRegion, child: MapNode) {
      this.region = region;
      this.child = child;
   }

   async do(): Promise<void> {
      if (this.snapshot) {
         await restoreRegionSubtree(this.snapshot);
         return;
      }
      await putMapNode(this.child);
      await putRegionRow(this.region);
   }

   async undo(): Promise<void> {
      this.snapshot = await snapshotRegionSubtree(this.region.id);
      await deleteRegionAndChild(this.region.id);
   }
}

/** Create a region and its empty child node as one step; see {@link AddRegionCommand}. */
export function createAddRegionCommand(region: MapRegion, child: MapNode): Command {
   return new AddRegionCommand(region, child);
}

// ==================
//  Reversible deletes (snapshot before, restore verbatim)
// ==================

/**
 * Delete a pin. Captures the full pin row and (for a POI) its `mapLocation` tag assignments before the first
 * delete, so `undo()` re-puts both in one transaction and the tag links survive. `do()`/redo reap the joins;
 * a quick pin carries none. The capture is verbatim + id-stable, and taken once so a redo re-deletes the same
 * row without re-reading gone joins.
 */
class DeletePinCommand implements Command {
   readonly label = 'map-delete-pin';
   private readonly pin: MapPin;
   private captured: { pin: MapPin; assignments: TagAssignmentRecord[] } | null = null;

   constructor(pin: MapPin) {
      this.pin = pin;
   }

   async do(): Promise<void> {
      if (!this.captured) {
         const assignments = this.pin.kind === 'poi' ? await listAssignmentsForEntities('mapLocation', [this.pin.id]) : [];
         this.captured = { pin: this.pin, assignments };
      }
      await deletePin(this.pin.id);
   }

   async undo(): Promise<void> {
      if (this.captured) await restorePin(this.captured.pin, this.captured.assignments);
   }
}

/** Delete a pin (POI or quick stamp), reversibly; see {@link DeletePinCommand}. */
export function createDeletePinCommand(pin: MapPin): Command {
   return new DeletePinCommand(pin);
}

/**
 * Promote a quick stamp to a POI in ONE step: remove the stamp, add the POI at the same position. The POI was
 * minted (and persisted) by the action; `do()` swaps the stamp out for it, and `undo()` swaps it back. Both
 * sides are captured verbatim and id-stable, so redo re-promotes the same rows. Neither carries tag joins (a
 * stamp has none; the fresh POI is untagged), so the swap needs no assignment handling.
 */
class PromotePinCommand implements Command {
   readonly label = 'map-promote-pin';
   private readonly quickPin: MapQuickPin;
   private readonly poi: MapPoi;

   constructor(quickPin: MapQuickPin, poi: MapPoi) {
      this.quickPin = quickPin;
      this.poi = poi;
   }

   async do(): Promise<void> {
      await swapPinRow(this.quickPin.id, this.poi);
   }

   async undo(): Promise<void> {
      await swapPinRow(this.poi.id, this.quickPin);
   }
}

/** Promote a quick stamp to a POI (remove the stamp, add the POI) as one reversible step; see {@link PromotePinCommand}. */
export function createPromotePinCommand(quickPin: MapQuickPin, poi: MapPoi): Command {
   return new PromotePinCommand(quickPin, poi);
}

/**
 * Delete a region and its whole child subtree. Captures the region, every map/region/pin in the subtree, and
 * all their `mapLocation` tag assignments before the first delete, so `undo()` re-puts the entire snapshot in
 * one transaction (id-stable, tag links intact). `do()`/redo run the cascade. The capture is taken once, so a
 * redo re-deletes without re-reading gone rows.
 */
class DeleteRegionCommand implements Command {
   readonly label = 'map-delete-region';
   private readonly regionId: string;
   private snapshot: RegionSubtreeSnapshot | null;

   constructor(regionId: string, snapshot: RegionSubtreeSnapshot | null = null) {
      this.regionId = regionId;
      this.snapshot = snapshot;
   }

   async do(): Promise<void> {
      if (!this.snapshot) this.snapshot = await snapshotRegionSubtree(this.regionId);
      await deleteRegionAndChild(this.regionId);
   }

   async undo(): Promise<void> {
      if (this.snapshot) await restoreRegionSubtree(this.snapshot);
   }
}

/**
 * Delete a region and its child subtree, reversibly; see {@link DeleteRegionCommand}. A pre-captured `snapshot`
 * (e.g. one the caller already took to size a toast) is adopted verbatim, so the subtree is read only once.
 */
export function createDeleteRegionCommand(regionId: string, snapshot: RegionSubtreeSnapshot | null = null): Command {
   return new DeleteRegionCommand(regionId, snapshot);
}

/**
 * Delete a quick-pin legend TYPE. Captures the type, its position in the root legend, and every stamp of it
 * across the tree before the first delete, so `undo()` reinserts the type at its prior slot and re-puts every
 * stamp in one transaction (id-stable). `do()`/redo strip the type from the root legend and reap its stamps.
 * Quick stamps carry no tag joins, so none are captured. The capture is taken once for a clean redo.
 */
class DeleteQuickPinTypeCommand implements Command {
   readonly label = 'map-delete-quick-type';
   private readonly rootId: string;
   private readonly key: string;
   private snapshot: { type: QuickPinType; index: number; stamps: MapQuickPin[] } | null = null;

   constructor(rootId: string, key: string) {
      this.rootId = rootId;
      this.key = key;
   }

   async do(): Promise<void> {
      const mapIds = await collectSubtreeMapIds(this.rootId);
      if (!this.snapshot) {
         const legend = (await getMap(this.rootId))?.legend ?? [];
         const index = legend.findIndex((type) => type.key === this.key);
         if (index >= 0) this.snapshot = { type: legend[index], index, stamps: await listQuickPinsByLegendKey(mapIds, this.key) };
      }
      await deleteQuickPinTypeCascade(this.rootId, this.key, mapIds);
   }

   async undo(): Promise<void> {
      if (this.snapshot) await restoreQuickPinType(this.rootId, this.snapshot.type, this.snapshot.index, this.snapshot.stamps);
   }
}

/** Delete a quick-pin legend type and every stamp of it, reversibly; see {@link DeleteQuickPinTypeCommand}. */
export function createDeleteQuickPinTypeCommand(rootId: string, key: string): Command {
   return new DeleteQuickPinTypeCommand(rootId, key);
}
