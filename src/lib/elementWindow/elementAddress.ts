// -- Type Imports --
import type { Character } from '@/lib/types/character';

/** The tracker list a character tracker lives in. */
export type TrackerSlot = keyof Character['trackers'];

/*
 * Where an element window's record lives. One window exists per address. Character and board addresses
 * name their owner so the owner's windows can be found and closed together; drawer items have no owner.
 */
export type ElementAddress =
   | { kind: 'drawerItem'; itemId: string }
   | { kind: 'characterCard'; characterId: string; cardId: string }
   | { kind: 'characterTracker'; characterId: string; slot: TrackerSlot; trackerId: string }
   | { kind: 'characterJournal'; characterId: string; journalId: string }
   | { kind: 'boardItem'; boardId: string; itemId: string };

/** A stable, unique string for an address; two addresses are the same window iff their keys match. */
export function addressKey(address: ElementAddress): string {
   switch (address.kind) {
      case 'drawerItem':
         return `drawerItem:${address.itemId}`;
      case 'characterCard':
         return `characterCard:${address.characterId}:${address.cardId}`;
      case 'characterTracker':
         return `characterTracker:${address.characterId}:${address.slot}:${address.trackerId}`;
      case 'characterJournal':
         return `characterJournal:${address.characterId}:${address.journalId}`;
      case 'boardItem':
         return `boardItem:${address.boardId}:${address.itemId}`;
   }
}

/** The id of the character or board that owns the record, or null for a drawer item. */
export function ownerIdOf(address: ElementAddress): string | null {
   switch (address.kind) {
      case 'drawerItem':
         return null;
      case 'boardItem':
         return address.boardId;
      default:
         return address.characterId;
   }
}
