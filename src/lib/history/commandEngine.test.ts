// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { createCommandEngine, type Command } from './commandEngine';

/*
 * Tests for the surface-agnostic command engine over pure in-memory commands (no persistence). The board's
 * own engine tests exercise it against the normalized repository; these prove the engine in isolation: the
 * stack behaviour (redo-clear, cap eviction), time-windowed coalescing (injected clock), and failure
 * resilience, none of which depend on any particular surface.
 */

/** A trivial reversible command over a single mutable cell, coalescible when a key is given. */
function setCell(cell: { value: number }, next: number, coalesceKey?: string): Command {
   let before = 0;
   let after = next;
   return {
      label: 'set-cell',
      coalesceKey,
      async do() {
         before = cell.value;
         cell.value = after;
      },
      async undo() {
         cell.value = before;
      },
      mergeCoalesced(other) {
         after = (other as { after?: number }).after ?? after;
         cell.value = after;
      },
      // Exposed so a coalescing merge can read the later target.
      after,
   } as Command & { after: number };
}

describe('command engine', () => {
   it('executes, undoes, and redoes a command', async () => {
      const cell = { value: 0 };
      const engine = createCommandEngine();

      await engine.execute(setCell(cell, 5));
      expect(cell.value).toBe(5);

      await engine.undo();
      expect(cell.value).toBe(0);
      expect(engine.canRedo()).toBe(true);

      await engine.redo();
      expect(cell.value).toBe(5);
   });

   it('clears the redo stack when a new command is executed', async () => {
      const cell = { value: 0 };
      const engine = createCommandEngine();
      await engine.execute(setCell(cell, 1));
      await engine.undo();
      expect(engine.canRedo()).toBe(true);

      await engine.execute(setCell(cell, 2));
      expect(engine.canRedo()).toBe(false);
   });

   it('caps the undo stack, dropping the oldest entry', async () => {
      const cell = { value: 0 };
      const engine = createCommandEngine({ undoLimit: 2 });
      await engine.execute(setCell(cell, 1));
      await engine.execute(setCell(cell, 2));
      await engine.execute(setCell(cell, 3));

      await engine.undo();
      await engine.undo();
      expect(engine.canUndo()).toBe(false); // the first entry was evicted
   });

   it('undo/redo are no-ops on empty stacks', async () => {
      const engine = createCommandEngine();
      await expect(engine.undo()).resolves.toBeUndefined();
      await expect(engine.redo()).resolves.toBeUndefined();
      expect(engine.canUndo()).toBe(false);
      expect(engine.canRedo()).toBe(false);
   });

   it('coalesces same-key commands within the window into one undo step', async () => {
      const cell = { value: 0 };
      let clock = 0;
      const engine = createCommandEngine({ now: () => clock });

      await engine.execute(setCell(cell, 10, 'move'));
      clock += 100; // within 600ms window
      await engine.execute(setCell(cell, 20, 'move'));
      expect(cell.value).toBe(20);

      await engine.undo(); // one step, back to the pre-burst value
      expect(cell.value).toBe(0);
      expect(engine.canUndo()).toBe(false);
   });

   it('does not coalesce once the window has elapsed', async () => {
      const cell = { value: 0 };
      let clock = 0;
      const engine = createCommandEngine({ now: () => clock });

      await engine.execute(setCell(cell, 10, 'move'));
      clock += 700; // outside the 600ms window
      await engine.execute(setCell(cell, 20, 'move'));

      await engine.undo();
      expect(cell.value).toBe(10); // two separate steps
      await engine.undo();
      expect(cell.value).toBe(0);
   });

   it('notifies subscribers and supports clear()/unsubscribe', async () => {
      const cell = { value: 0 };
      const engine = createCommandEngine();
      let notifications = 0;
      const unsubscribe = engine.subscribe(() => { notifications += 1; });

      await engine.execute(setCell(cell, 1));
      expect(notifications).toBeGreaterThan(0);

      engine.clear();
      expect(engine.canUndo()).toBe(false);
      expect(engine.canRedo()).toBe(false);

      unsubscribe();
      const after = notifications;
      await engine.execute(setCell(cell, 2));
      expect(notifications).toBe(after); // no longer notified
   });

   it('keeps the entry on the stack when an undo throws', async () => {
      const engine = createCommandEngine();
      const command: Command = {
         label: 'boom',
         async do() {},
         async undo() { throw new Error('nope'); },
      };
      await engine.execute(command);
      await expect(engine.undo()).rejects.toThrow(/nope/);
      expect(engine.canUndo()).toBe(true); // re-pushed, nothing leaked to redo
      expect(engine.canRedo()).toBe(false);
   });
});
