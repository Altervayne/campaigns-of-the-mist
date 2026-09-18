// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { reapEntityAssignments, restoreAssignments } from '@/lib/tags/tagRepository';
import * as demoMapBackend from '@/lib/tutorial/demo/demoMapBackend';

// -- Type Imports --
import type { MapPin, MapPoi, MapQuickPin, QuickPinType } from '@/lib/types/map';
import type { TagAssignmentRecord } from '@/lib/tags/tagRecords';

/*
 * Framework-agnostic data-access layer for map pins. Pure persistence: no React, no zustand, no toasts, no
 * console. A pin is a flat row keyed by `mapId` (the board-item model); nothing outside this module (and
 * `mapCascade`) touches `db.mapPins`. A POI's global tags ride the shared Phase-A join (`tagAssignments`,
 * `entityType: 'mapLocation'`) - deleting a POI reaps its assignments in the same transaction so no dangling
 * tag links survive. Rows lacking a usable kind + position are ignored on read (never a crash).
 *
 * A demo pin (owned by the tutorial engine's in-memory backend, classified by a reverse index since pin
 * ids are cuids) routes here to that backend, touching Dexie for NOTHING; a demo node id (the sentinel
 * prefix) routes a fresh pin there too. Demo pins carry no tag joins. Real ids are unchanged; demo pins
 * never enter `db.mapPins`, so the whole-table readers exclude them inherently.
 */

/** Whether a stored pin carries a usable kind + finite position. Invalid rows are ignored on read. */
function isValidPin(pin: MapPin): boolean {
   return (pin.kind === 'poi' || pin.kind === 'quick') && Number.isFinite(pin.x) && Number.isFinite(pin.y);
}

/** Creates a POI on `mapId` at (x, y) with a default-ish name (and optional colour/icon) and returns it. */
export async function createPoi(input: { mapId: string; x: number; y: number; name: string; color?: string; icon?: string }): Promise<MapPoi> {
   if (demoMapBackend.ownsNode(input.mapId)) return demoMapBackend.createPoi(input);
   const now = Date.now();
   const poi: MapPoi = {
      id: cuid(),
      mapId: input.mapId,
      kind: 'poi',
      x: input.x,
      y: input.y,
      name: input.name,
      order: now,
      createdAt: now,
      updatedAt: now,
      ...(input.color ? { color: input.color } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
   };
   await db.mapPins.add(poi);
   return poi;
}

/** Creates a quick-pin stamp on `mapId` at (x, y) referencing legend type `legendKey`, and returns it. */
export async function createQuickPin(input: { mapId: string; legendKey: string; x: number; y: number }): Promise<MapQuickPin> {
   if (demoMapBackend.ownsNode(input.mapId)) return demoMapBackend.createQuickPin(input);
   const now = Date.now();
   const pin: MapQuickPin = {
      id: cuid(),
      mapId: input.mapId,
      kind: 'quick',
      legendKey: input.legendKey,
      x: input.x,
      y: input.y,
      order: now,
      createdAt: now,
      updatedAt: now,
   };
   await db.mapPins.add(pin);
   return pin;
}

/**
 * Deletes every quick-pin stamp of legend type `legendKey` across the given node ids (a tree's nodes).
 * Used when a legend type is deleted, so no stamp is left referencing a gone type. Returns the count removed.
 */
export async function deleteQuickPinsByLegendKey(mapIds: string[], legendKey: string): Promise<number> {
   const stamps = await db.mapPins.where('mapId').anyOf(mapIds).toArray();
   const doomed = stamps.filter((pin) => pin.kind === 'quick' && pin.legendKey === legendKey).map((pin) => pin.id);
   await db.mapPins.bulkDelete(doomed);
   return doomed.length;
}

/** Counts the quick-pin stamps of legend type `legendKey` across the given node ids (for a delete confirm). */
export async function countQuickPinsByLegendKey(mapIds: string[], legendKey: string): Promise<number> {
   if (mapIds.some((id) => demoMapBackend.ownsNode(id))) return demoMapBackend.countQuickPinsByLegendKey(mapIds, legendKey);
   const stamps = await db.mapPins.where('mapId').anyOf(mapIds).toArray();
   return stamps.filter((pin) => pin.kind === 'quick' && pin.legendKey === legendKey).length;
}

/** The quick-pin stamps of legend type `legendKey` across the given node ids, verbatim (for a delete snapshot). */
export async function listQuickPinsByLegendKey(mapIds: string[], legendKey: string): Promise<MapQuickPin[]> {
   if (mapIds.some((id) => demoMapBackend.ownsNode(id))) return demoMapBackend.listQuickPinsByLegendKey(mapIds, legendKey);
   const stamps = await db.mapPins.where('mapId').anyOf(mapIds).toArray();
   return stamps.filter((pin): pin is MapQuickPin => pin.kind === 'quick' && pin.legendKey === legendKey);
}

/**
 * Deletes a legend type from the tree's ROOT legend AND reaps every stamp of it across `mapIds`, in ONE
 * transaction (a stamp with no backing type has no style). `mapIds` is the whole tree, collected upstream.
 * Idempotent.
 */
export function deleteQuickPinTypeCascade(rootId: string, key: string, mapIds: string[]): Promise<void> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.deleteQuickPinTypeCascade(rootId, key, mapIds);
   return db.transaction('rw', [db.maps, db.mapPins], async () => {
      const root = await db.maps.get(rootId);
      if (root) await db.maps.update(rootId, { legend: (root.legend ?? []).filter((type) => type.key !== key) });
      const stamps = await db.mapPins.where('mapId').anyOf(mapIds).toArray();
      const doomed = stamps.filter((pin) => pin.kind === 'quick' && pin.legendKey === key).map((pin) => pin.id);
      await db.mapPins.bulkDelete(doomed);
   });
}

/**
 * Restores a legend `type` at its prior `index` on the tree's ROOT legend AND re-puts its captured `stamps`
 * verbatim, in ONE transaction (the inverse of {@link deleteQuickPinTypeCascade}). Id-stable; the index is
 * clamped so a shifted legend still accepts it.
 */
export function restoreQuickPinType(rootId: string, type: QuickPinType, index: number, stamps: MapQuickPin[]): Promise<void> {
   if (demoMapBackend.ownsNode(rootId)) return demoMapBackend.restoreQuickPinType(rootId, type, index, stamps);
   return db.transaction('rw', [db.maps, db.mapPins], async () => {
      const root = await db.maps.get(rootId);
      if (root) {
         const legend = [...(root.legend ?? [])];
         legend.splice(Math.min(Math.max(index, 0), legend.length), 0, type);
         await db.maps.update(rootId, { legend });
      }
      await db.mapPins.bulkPut(stamps);
   });
}

/** Loads a pin by id, or `undefined` when absent or invalid. */
export async function getPin(id: string): Promise<MapPin | undefined> {
   if (demoMapBackend.ownsPin(id)) return demoMapBackend.getPin(id);
   const pin = await db.mapPins.get(id);
   return pin && isValidPin(pin) ? pin : undefined;
}

/** Lists the valid pins on `mapId`, oldest first (invalid rows are ignored). */
export async function listPins(mapId: string): Promise<MapPin[]> {
   if (demoMapBackend.ownsNode(mapId)) return demoMapBackend.listPins(mapId);
   const pins = await db.mapPins.where('mapId').equals(mapId).sortBy('order');
   return pins.filter(isValidPin);
}

/** Patches a POI's editable fields, refreshing `updatedAt`. A no-op when absent. */
export async function updatePoi(id: string, patch: Partial<Pick<MapPoi, 'name' | 'icon' | 'color' | 'target' | 'body' | 'coverAssetHash'>>): Promise<void> {
   await db.mapPins.update(id, { ...patch, updatedAt: Date.now() });
}

/** Applies an arbitrary pin field patch (move + detail), refreshing `updatedAt`. Powers reversible pin commands. A no-op when absent. */
export async function patchPin(id: string, patch: Partial<MapPin>): Promise<void> {
   if (demoMapBackend.ownsPin(id)) return demoMapBackend.patchPin(id, patch);
   await db.mapPins.update(id, { ...patch, updatedAt: Date.now() });
}

/** Puts a pin row verbatim (no id minting), for a reversible add's redo. Idempotent. */
export async function putPinRow(pin: MapPin): Promise<void> {
   if (demoMapBackend.ownsNode(pin.mapId)) return demoMapBackend.putPinRow(pin);
   await db.mapPins.put(pin);
}

/** Deletes a pin row by id, without touching tag joins (the inverse of a fresh {@link putPinRow}). Idempotent. */
export async function deletePinRow(id: string): Promise<void> {
   if (demoMapBackend.ownsPin(id)) return demoMapBackend.deletePinRow(id);
   await db.mapPins.delete(id);
}

/**
 * Swaps one pin row for another in ONE transaction: deletes `deleteId`, then puts `pin`. Powers the reversible
 * promote (quick stamp -> POI) and its own inverse (swap the arguments). Neither side carries tag joins - a
 * quick stamp has none, and a freshly promoted POI is untagged - so no assignment reaping is needed. Idempotent.
 */
export function swapPinRow(deleteId: string, pin: MapPin): Promise<void> {
   if (demoMapBackend.ownsPin(deleteId) || demoMapBackend.ownsNode(pin.mapId)) return demoMapBackend.swapPinRow(deleteId, pin);
   return db.transaction('rw', db.mapPins, async () => {
      await db.mapPins.delete(deleteId);
      await db.mapPins.put(pin);
   });
}

/** Moves a pin to (x, y), refreshing `updatedAt`. A no-op when absent. */
export async function movePin(id: string, x: number, y: number): Promise<void> {
   await db.mapPins.update(id, { x, y, updatedAt: Date.now() });
}

/**
 * Deletes a pin AND its tag assignments in ONE transaction (a POI's `mapLocation` join rows must not
 * outlive it). Idempotent.
 */
export function deletePin(id: string): Promise<void> {
   if (demoMapBackend.ownsPin(id)) return demoMapBackend.deletePin(id);
   return db.transaction('rw', [db.mapPins, db.tagAssignments], async () => {
      await db.mapPins.delete(id);
      await reapEntityAssignments('mapLocation', id);
   });
}

/**
 * Re-puts a captured pin row AND its captured `mapLocation` assignments in ONE transaction (the inverse of
 * {@link deletePin}). Both verbatim and id-stable, so a POI's tag links survive an undo. A quick pin passes
 * an empty assignment set. Idempotent.
 */
export function restorePin(pin: MapPin, assignments: TagAssignmentRecord[]): Promise<void> {
   if (demoMapBackend.ownsNode(pin.mapId)) return demoMapBackend.restorePin(pin);
   return db.transaction('rw', [db.mapPins, db.tagAssignments], async () => {
      await db.mapPins.put(pin);
      await restoreAssignments(assignments);
   });
}

/** Lists EVERY pin, for the asset GC's cover-reference scan. Reads the whole table (rare path). */
export function listAllPins(): Promise<MapPin[]> {
   return db.mapPins.toArray();
}

/** Deletes every pin row (powers "Reset app"). Tag assignments are reaped by the tag layer's own clear. */
export async function clearAllPins(): Promise<void> {
   await db.mapPins.clear();
}
