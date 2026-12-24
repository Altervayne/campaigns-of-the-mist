// -- Type Imports --
import type { OpenTab, TabType, useTabManagerActions } from '@/lib/character/tabManagerStore';
import type { WindowOwnerName } from '@/lib/elementWindow/elementWindowToasts';
import type { UndoTarget } from '@/lib/elementWindow/elementWindowUndo';
import type { LinkMetadata } from '@/lib/portals/linkMetadata';
import type { OpenEntityDeps } from '@/lib/portals/openEntityTab';
import type { WorkspaceContribution } from './contributions';

/*
 * What the tab system needs from a kind of tab. Each kind has one descriptor, listed in `registry.ts`, and the
 * tab store calls it instead of branching on the type. A descriptor never imports the tab store at runtime:
 * the store imports the registry, so that would be a cycle.
 *
 * Most kinds keep one instance per open tab. A kind may instead share one store that holds the active tab only:
 * `activate` then does the loading, and a background tab has no instance.
 */

/** The display fields a tab keeps while its document is not loaded. An omitted field keeps its last value. */
export type TabLabel = Pick<OpenTab, 'title' | 'game' | 'dirty'>;

/** An item found by id, ready to open. */
export interface StoredCopy {
   /** Opens the tab, bringing the working row back when it is gone. */
   reopen: (actions: ReturnType<typeof useTabManagerActions>) => Promise<void>;
}

export interface WorkspaceKind {
   readonly type: TabType;
   /** Whether a phone can show this kind. */
   readonly supportedOnMobile: boolean;
   /** Share of the phone's resident budget one live instance takes. */
   readonly mobileWeight: number;
   /** When following a link to a closed item records the jump on the portal trail. */
   readonly linkTrail: 'beforeOpen' | 'afterOpen';
   /** The commands the shell offers while a tab of this kind is active. */
   readonly contributions: readonly WorkspaceContribution[];
   /** The `accept` string of a picker that imports or updates a document of this kind. Absent when none does. */
   readonly importAccepts?: string;

   // -- Opening --
   /** Writes a new empty row and returns its id. Absent when creating needs input, or the kind is only imported. */
   create?: () => Promise<string>;
   /**
    * Loads `id` for a tab about to open. `show` adds the tab: before a slow load, after a fast one. It takes the
    * label of a kind whose background tabs have no instance to read it from.
    */
   open: (id: string, show: (label?: TabLabel) => void) => Promise<void>;
   /** Finds a closed item by id, working row first, then drawer copy. `null` when neither exists. */
   findStored: (id: string) => Promise<StoredCopy | null>;

   // -- Links --
   /** Names the target of a link. Absent when its drawer item does. */
   loadLinkMetadata?: (id: string, pin?: string) => Promise<LinkMetadata>;
   /** Follows a link in full. Absent when its id is that of the tab, which the caller then focuses or reopens. */
   openLink?: (id: string, pin: string | undefined, deps: OpenEntityDeps) => Promise<void>;
   /** Shows `page` in the active instance, just opened from a link. */
   showPage?: (page: number) => void;

   // -- Live instance --
   /**
    * Loads `id` from its row. Returns `false`, creating no instance, when the row is missing. A shared store only
    * checks the row.
    */
   hydrate: (id: string) => Promise<boolean>;
   /** Loads `id` into its existing instance, which stays when the row is missing. Does nothing for a shared store. */
   load: (id: string) => Promise<void>;
   /** Creates the empty instance for `id` when there is none. Does nothing for a shared store. */
   ensureInstance: (id: string) => void;
   /** Whether the instance for `id` holds its document, or is already loading it. */
   isLoaded: (id: string) => boolean;
   /** The ids of every live instance. */
   instanceIds: () => string[];
   /**
    * Points the kind at `id`, or at nothing with `null`. The caller clears the other kinds. Going
    * from one id to another takes a single call, never `null` in between.
    */
   activate: (id: string | null) => void;
   /**
    * The history undo walks in the instance the kind points at. `null` when it points at none, or when the
    * document's own editor owns its undo.
    */
   undoTarget: () => UndoTarget | null;

   // -- Reading --
   /** The tab's live name, or its stored title when only the active tab is loaded. `''` when unknown. */
   readName: (tab: OpenTab) => string;
   /** The live display fields, or `null` while the document is not loaded. */
   tabLabel: (id: string) => TabLabel | null;
   /** Reports a tab's label each time its live name changes, for a tab strip that reads the stored title. */
   watchLabel?: (onChange: (id: string, label: TabLabel) => void) => () => void;
   /** Whether closing `id` would lose work. */
   isDirty: (id: string) => Promise<boolean>;
   /**
    * The owner named in the toast when the element windows of `id` close; call it before `dispose`. Absent when
    * the kind owns no element windows.
    */
   windowOwner?: (id: string) => WindowOwnerName;

   // -- Saving and teardown --
   /** Clears the unsaved flag of `id`. */
   markSaved: (id: string) => void;
   /**
    * Writes pending edits now. Reads them before returning, and resolves once every write under way has settled:
    * to `true` when everything of `id` is stored, or nothing is loaded, and to `false` when a write failed. A kind
    * that saves piece by piece also answers `false` for an earlier failure whose content it cannot write again,
    * until the document is loaded again. Never rejects.
    */
   flush: (id: string) => Promise<boolean>;
   /** Drops the live instance and keeps the row. Call `flush` first: a kind may drop what is still pending. */
   dispose: (id: string) => void;
   /**
    * Closes `id` for good: the instance is gone when the call returns, and the promise resolves once the stored
    * side has settled. Never rejects. A row its drawer item references stays.
    */
   close: (id: string) => Promise<void>;
   /** Drops the instance and its row, which another copy replaces. A row its drawer item references stays. */
   discard: (id: string) => Promise<void>;
}
