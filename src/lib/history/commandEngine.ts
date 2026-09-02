/*
 * Surface-agnostic command/undo engine: in-memory undo/redo stacks over inverse-delta commands.
 * A command captures whatever it needs to revert itself; the engine owns the two stacks, the depth
 * cap, and the time-windowed coalescing. Pure logic - no React, no store, no persistence of its own.
 * A factory with NO singleton: each surface (a board tab, a map node) creates and owns its own engine,
 * so two engines over the same table never cross-wire (commands operate by id).
 */

/**
 * A single reversible operation.
 *
 * `do()` performs the operation (and is re-run for redo); `undo()` reverts it using data the command
 * captured. A command captures whatever it needs to revert before/while `do()` mutates, and is written
 * so re-running `do()` from that captured state is id-stable (a create re-inserts its original record
 * rather than minting a new id).
 */
export interface Command {
   /** Diagnostic label (not shown to users). */
   readonly label: string;
   /**
    * Optional coalescing key. Consecutive commands with the same key, executed within the engine's
    * coalescing window, merge into one undo step.
    */
   readonly coalesceKey?: string;
   /** Performs (or redoes) the operation. */
   do(): Promise<void>;
   /** Reverts the operation using captured inverse data. */
   undo(): Promise<void>;
   /**
    * Folds a later coalescing-compatible command into this one: this command keeps its original
    * "before" state and adopts the other's "after" state. Present only on coalescible commands.
    */
   mergeCoalesced?(next: Command): void;
}

/** The undo/redo engine surface a surface store drives and mirrors. */
export interface CommandEngine {
   /** Runs a command and records it for undo (coalescing into the top entry when eligible); clears redo. */
   execute(command: Command): Promise<void>;
   /** Reverts the most recent command and moves it to the redo stack. No-op when empty. */
   undo(): Promise<void>;
   /** Re-runs the most recently undone command and moves it back to the undo stack. No-op when empty. */
   redo(): Promise<void>;
   /** Whether there is anything to undo. */
   canUndo(): boolean;
   /** Whether there is anything to redo. */
   canRedo(): boolean;
   /** Empties both stacks (e.g. on delete-all / reset). */
   clear(): void;
   /** Subscribes to stack changes; returns an unsubscribe function. */
   subscribe(listener: () => void): () => void;
}

/** Tuning for {@link createCommandEngine}; defaults are cap 50, window 600 ms. */
export interface CommandEngineOptions {
   /** Maximum undo depth; oldest entries are dropped beyond it. Default 50. */
   undoLimit?: number;
   /** Coalescing window in milliseconds. Default 600. */
   coalesceWindowMs?: number;
   /** Clock source (injectable for tests). Default {@link Date.now}. */
   now?: () => number;
}

interface UndoStackEntry {
   command: Command;
   executedAt: number;
}

/**
 * Creates a command engine with in-memory, per-instance undo/redo stacks. Executing a command clears
 * the redo stack; the undo stack is capped (oldest dropped); coalescing merges consecutive same-key
 * commands within the window. Commands operate by id, so two engines over the same table do not
 * interfere. There is intentionally no singleton - each surface owns its own engine.
 */
export function createCommandEngine(options: CommandEngineOptions = {}): CommandEngine {
   const undoLimit = options.undoLimit ?? 50;
   const coalesceWindowMs = options.coalesceWindowMs ?? 600;
   const now = options.now ?? Date.now;

   const undoStack: UndoStackEntry[] = [];
   let redoStack: Command[] = [];
   const listeners = new Set<() => void>();

   const notify = (): void => {
      for (const listener of listeners) listener();
   };

   return {
      async execute(command) {
         await command.do();

         const topEntry = undoStack[undoStack.length - 1];
         if (
            command.coalesceKey != null &&
            topEntry !== undefined &&
            topEntry.command.coalesceKey === command.coalesceKey &&
            now() - topEntry.executedAt <= coalesceWindowMs &&
            topEntry.command.mergeCoalesced
         ) {
            topEntry.command.mergeCoalesced(command);
            topEntry.executedAt = now();
         } else {
            undoStack.push({ command, executedAt: now() });
            if (undoStack.length > undoLimit) undoStack.shift();
         }

         redoStack = [];
         notify();
      },

      async undo() {
         const entry = undoStack.pop();
         if (!entry) return;
         try {
            await entry.command.undo();
         } catch (error) {
            undoStack.push(entry);
            notify();
            throw error;
         }
         redoStack.push(entry.command);
         notify();
      },

      async redo() {
         const command = redoStack.pop();
         if (!command) return;
         try {
            await command.do();
         } catch (error) {
            redoStack.push(command);
            notify();
            throw error;
         }
         undoStack.push({ command, executedAt: now() });
         if (undoStack.length > undoLimit) undoStack.shift();
         notify();
      },

      canUndo() {
         return undoStack.length > 0;
      },

      canRedo() {
         return redoStack.length > 0;
      },

      clear() {
         undoStack.length = 0;
         redoStack = [];
         notify();
      },

      subscribe(listener) {
         listeners.add(listener);
         return () => {
            listeners.delete(listener);
         };
      },
   };
}
