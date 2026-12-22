// -- Utils Imports --
import { DrawerNotFoundError } from '@/lib/drawer/drawerErrors';
import { stripWindowDisplayState } from './windowDisplayState';

// -- Type Imports --
import type { DrawerItemContent, GeneralItemType } from '@/lib/types/drawer';

/** The parts of a stored drawer row the sink reads. */
export interface DrawerItemSinkRow {
   type: GeneralItemType;
   content: DrawerItemContent;
}

export interface DrawerItemSinkOptions {
   itemId: string;
   /** Reads the stored row; undefined when it is gone. */
   readStored: (itemId: string) => Promise<DrawerItemSinkRow | undefined>;
   /** Writes the new content as one undoable drawer command. */
   execute: (itemId: string, content: DrawerItemContent) => Promise<void>;
   /** Called once, when the row is found missing. */
   onTombstone?: () => void;
}

export interface DrawerItemSink {
   /** Queues one write of `next`; resolves when it and every write before it have settled. */
   commit: (next: unknown) => Promise<void>;
   /** Resolves once every queued write has settled. */
   idle: () => Promise<void>;
   /** Count of writes ever queued. A reader compares it across an await to detect new work. */
   version: () => number;
   /** Whether a queued write has not settled yet. */
   pending: () => boolean;
   isTombstoned: () => boolean;
   /** The serialized content of the last write this sink executed, or null before any. */
   lastWritten: () => string | null;
}

/** The comparison form of a drawer item's content. */
export function serializeDrawerContent(value: unknown): string {
   return JSON.stringify(value ?? null);
}

/** The writes under way across every sink, and the rows whose last write failed. A write replaces the whole row. */
const underWay = new Set<Promise<void>>();
const failedItemIds = new Set<string>();

/** Waits for the queued writes of every sink, then returns the ids of the rows whose last write failed. */
export async function settleDrawerItemWrites(): Promise<string[]> {
   await Promise.allSettled([...underWay]);
   return [...failedItemIds];
}

/** Forgets a failed write whose row is gone: there is nothing left to save. */
export function forgetDrawerItemFailure(itemId: string): void {
   failedItemIds.delete(itemId);
}

/*
 * The one writer behind a drawer-backed element window. The drawer command engine runs commands as they come,
 * so two overlapping update commands would both capture the same "previous" content and undo would skip a
 * step; the sink chains every write so each one reads the row only after the last has landed. Each write takes
 * the display fields from the stored row, so window-local state never reaches it, and a write that changes
 * nothing is skipped. Once the row is gone the sink is a tombstone: every later write is dropped, and nothing
 * is ever re-created.
 */
export function createDrawerItemSink({ itemId, readStored, execute, onTombstone }: DrawerItemSinkOptions): DrawerItemSink {
   let chain: Promise<void> = Promise.resolve();
   let queued = 0;
   let version = 0;
   let tombstoned = false;
   let lastWritten: string | null = null;

   const tombstone = () => {
      if (tombstoned) return;
      tombstoned = true;
      onTombstone?.();
   };

   const write = async (next: unknown): Promise<void> => {
      if (tombstoned) return;
      const stored = await readStored(itemId);
      if (!stored) {
         tombstone();
         return;
      }
      const content = stripWindowDisplayState(stored.type, next as DrawerItemContent, stored.content);
      const serialized = serializeDrawerContent(content);
      if (serialized === serializeDrawerContent(stored.content)) return;
      try {
         await execute(itemId, content);
         lastWritten = serialized;
      } catch (error) {
         if (error instanceof DrawerNotFoundError) tombstone();
         else throw error;
      }
   };

   return {
      commit: (next) => {
         if (tombstoned) return chain;
         version += 1;
         queued += 1;
         const settled: Promise<void> = chain
            .then(async () => {
               await write(next);
               failedItemIds.delete(itemId);
            })
            .catch((error: unknown) => {
               console.error('Element window write failed', error);
               failedItemIds.add(itemId);
            })
            .finally(() => {
               queued -= 1;
               underWay.delete(settled);
            });
         underWay.add(settled);
         chain = settled;
         return chain;
      },
      idle: () => chain,
      version: () => version,
      pending: () => queued > 0,
      isTombstoned: () => tombstoned,
      lastWritten: () => lastWritten,
   };
}
