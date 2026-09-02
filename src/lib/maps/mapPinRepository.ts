// -- Library Imports --
import cuid from 'cuid';

// -- Local Imports --
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import { reapEntityAssignments } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { MapPin, MapPoi, MapQuickPin } from '@/lib/types/map';

/*
 * Framework-agnostic data-access layer for map pins. Pure persistence: no React, no zustand, no toasts, no
 * console. A pin is a flat row keyed by `mapId` (the board-item model); nothing outside this module (and
 * `mapCascade`) touches `db.mapPins`. A POI's global tags ride the shared Phase-A join (`tagAssignments`,
 * `entityType: 'mapLocation'`) - deleting a POI reaps its assignments in the same transaction so no dangling
 * tag links survive. Rows lacking a usable kind + position are ignored on read (never a crash).
 */

/** Whether a stored pin carries a usable kind + finite position. Invalid rows are ignored on read. */
function isValidPin(pin: MapPin): boolean {
   return (pin.kind === 'poi' || pin.kind === 'quick') && Number.isFinite(pin.x) && Number.isFinite(pin.y);
}

/** Creates a POI on `mapId` at (x, y) with a default-ish name (and optional colour) and returns it. */
export async function createPoi(input: { mapId: string; x: number; y: number; name: string; color?: string }): Promise<MapPoi> {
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
   };
   await db.mapPins.add(poi);
   return poi;
}

/** Creates a quick-pin stamp on `mapId` at (x, y) referencing legend type `legendKey`, and returns it. */
export async function createQuickPin(input: { mapId: string; legendKey: string; x: number; y: number }): Promise<MapQuickPin> {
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
   const stamps = await db.mapPins.where('mapId').anyOf(mapIds).toArray();
   return stamps.filter((pin) => pin.kind === 'quick' && pin.legendKey === legendKey).length;
}

/** Loads a pin by id, or `undefined` when absent or invalid. */
export async function getPin(id: string): Promise<MapPin | undefined> {
   const pin = await db.mapPins.get(id);
   return pin && isValidPin(pin) ? pin : undefined;
}

/** Lists the valid pins on `mapId`, oldest first (invalid rows are ignored). */
export async function listPins(mapId: string): Promise<MapPin[]> {
   const pins = await db.mapPins.where('mapId').equals(mapId).sortBy('order');
   return pins.filter(isValidPin);
}

/** Patches a POI's editable fields, refreshing `updatedAt`. A no-op when absent. */
export async function updatePoi(id: string, patch: Partial<Pick<MapPoi, 'name' | 'icon' | 'color' | 'target' | 'body' | 'coverAssetHash'>>): Promise<void> {
   await db.mapPins.update(id, { ...patch, updatedAt: Date.now() });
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
   return db.transaction('rw', [db.mapPins, db.tagAssignments], async () => {
      await db.mapPins.delete(id);
      await reapEntityAssignments('mapLocation', id);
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
