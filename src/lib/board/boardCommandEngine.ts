// -- Shared Engine Imports --
import { createCommandEngine } from '@/lib/history/commandEngine';
import type { Command, CommandEngine, CommandEngineOptions } from '@/lib/history/commandEngine';

/*
 * The board's view of the shared command engine (`@/lib/history/commandEngine`). The engine is now
 * surface-agnostic; this module keeps the board's historical names so board code reads unchanged.
 * Boards are multi-tab, so each board store creates and owns its own engine via this factory.
 */

/** The board's alias for the shared {@link Command}. */
export type BoardCommand = Command;
/** The board's alias for the shared {@link CommandEngine}. */
export type BoardCommandEngine = CommandEngine;
/** The board's alias for the shared {@link CommandEngineOptions}. */
export type BoardCommandEngineOptions = CommandEngineOptions;

/** Creates a per-board command engine (see {@link createCommandEngine}). */
export const createBoardCommandEngine = createCommandEngine;
