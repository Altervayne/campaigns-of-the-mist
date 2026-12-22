// -- Other Library Imports --
import { create } from 'zustand';

// -- Utils Imports --
import { harmonizeData } from '@/lib/harmonization';
import { DEFAULT_SHEET_ZOOM, clampSheetZoom } from './sheetZoom';
import { reIdCharacterAggregate } from './reIdCharacterAggregate';

// -- Store Imports --
import { buildNewCharacter } from '@/lib/stores/characterStore';

// -- Local Imports --
import {
   SINGLE_ACTIVE_INSTANCE_ID,
   disposeInstance,
   getCharacterInstanceIds,
   getMenuFallbackInstance,
   getOrCreateInstance,
   peekInstance,
   setActiveInstance,
} from './characterStoreRegistry';
import { attachPersistenceHandle, detachPersistenceHandle, discardPersistenceHandle, finishBootHydration } from './characterPersistence';
import { deleteCharacter, getCharacter } from './characterRepository';
import { readWorkspace, writeWorkspace } from './workspaceSession';
import { getEffectiveDeviceType } from '@/hooks/useDeviceType';
import { disposeBoardInstance, getOrCreateBoardInstance, peekBoardInstance, setActiveBoardInstance } from '@/lib/board/boardStoreRegistry';
import { createBoard, deleteBoard, loadBoard } from '@/lib/board/boardRepository';
import { DEFAULT_BOARD_NAME } from '@/lib/board/boardRecords';
import { refreezeDrawerlessNoteReferences } from '@/lib/board/refreezeNoteReferences';
import { disposeNoteInstance, getNoteInstanceIds, getOrCreateNoteInstance, peekNoteInstance, setActiveNoteInstance } from '@/lib/notes/noteStoreRegistry';
import { createNote, deleteNote, getNote } from '@/lib/notes/noteRepository';
import { disposePdfInstance, getOrCreatePdfInstance, peekPdfInstance, setActivePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { deletePdf, getPdf } from '@/lib/pdf/pdfRepository';
import { useMapStore } from '@/lib/stores/mapStore';
import { createMap, getMap } from '@/lib/maps/mapRepository';
import { deleteMapSubtree } from '@/lib/maps/mapCascade';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { reconcileMapItemOnPark, reloadDrawerIfOpen } from '@/lib/maps/mapDrawerItem';
import { ownedBy, useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { notifyOwnerWindowsClosed } from '@/lib/elementWindow/elementWindowToasts';
import { closeWindowsBeforeCheck, reopenWindows, takeClosedWindows } from '@/lib/elementWindow/ownerWindowClose';
import { deriveUnsavedFlag } from '@/lib/save/deriveUnsavedFlag';
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';

// -- Journey (portal trail) Imports --
import {
   EMPTY_JOURNEY,
   dropJourneyEntry,
   goToJourneyIndex,
   journeyBack,
   journeyForward,
   pushJourney,
   rekeyJourneyEntity,
} from './journey';

// -- Type Imports --
import type { Character } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/drawer';
import type { Workspace } from './workspaceSession';
import type { JourneyEntry, JourneySlice } from './journey';
import type { WindowOwnerName } from '@/lib/elementWindow/elementWindowToasts';

/*
 * TabManager: owns the open/create/close lifecycle of character tabs: instance
 * creation/disposal, persistence-handle attach/detach, the registry's active pointer,
 * and the workspace session pointer. The per-character store actions (loadCharacter
 * etc.) stay strictly per-character; the TabManager calls them internally to populate
 * or clear an instance, while the UI drives it.
 *
 * PLATFORM SPLIT:
 * - DESKTOP keeps every open instance live (focus-or-add; dispose only on explicit
 *   `closeTab`). "Return to Menu" = `deactivate()` (show the menu, keep the tabs).
 * - MOBILE holds at most ONE live character instance (plus the permanent menu
 *   fallback): the `mobile*` actions dispose the current live instance before
 *   opening/creating the next, but never prune `openTabs` (the shared desktop set).
 * Boot is platform-aware (`runCharacterBoot`): desktop hydrates all tabs (active
 * first), mobile hydrates only the active one.
 *
 * TAB KINDS: tabs are characters, boards, notes, pdfs, or maps. Character/board/note/pdf live in
 * separate registries; a map uses the singleton `mapStore` (only the active map is ever resident).
 * The TabManager owns the single active pointer across all kinds: exactly one tab is active, and
 * activating one kind PARKS the others (a board/note/pdf/map tab parks the character registry on the
 * menu fallback, so no sheet shows; and clears whichever pointers it isn't). Boards, notes, pdfs, and
 * maps are desktop-only; the `mobile*` actions and `bootMobile` never make them resident.
 *
 * PORTAL TRAIL: the TabManager also owns the `journey` slice - an EPHEMERAL back-stack of portal navigations
 * (see `journey.ts`). It lives here because the TabManager is the ONE place that knows the active pointer moved
 * across all three kinds. It is grown ONLY from portal activation (never from `setActiveTab`, where a manual
 * click and a portal-follow are indistinguishable), and is session-only: `persistWorkspace` writes just
 * `{openTabs, activeId}`, so the trail is simply never serialized and dies on reload.
 */

/** The kind of a tab. Boards, notes, pdfs, and maps are desktop-only. */
export type TabType = 'character' | 'board' | 'note' | 'pdf' | 'map';

/** A tab in the workspace, in tab order. */
export interface OpenTab {
   /** The id keying the tab's store instance: a character id, or (for a board) its `boards` row id. */
   id: string;
   /** Discriminant for the tab's content type. */
   type: TabType;
   /** Desktop character-sheet zoom factor (content scale); absent means the default 1. */
   zoom?: number;
   /**
    * Last-known display name. Denormalized so a cold (evicted or boot-dormant) tab with no
    * live instance can still render in the mobile switcher; kept fresh from the live instance
    * while resident. Desktop ignores it and reads the live instance directly.
    */
   title?: string;
   /** Last-known game, denormalized alongside {@link OpenTab.title} for the cold-tab switcher. */
   game?: GameSystem;
   /** Last-known unsaved-changes flag, denormalized alongside {@link OpenTab.title}. */
   dirty?: boolean;
}

interface TabManagerState {
   /** Open tabs in order. */
   openTabs: OpenTab[];
   /** The active tab's id, or `null` when at the menu (the menu fallback instance is active). */
   activeTabId: string | null;
   /** The desktop tab whose close awaits the unsaved-changes confirm, or `null`. Session-only. */
   pendingCloseTabId: string | null;
   /**
    * The portal trail: an EPHEMERAL, in-memory back-stack of portal navigations. Session-only - NEVER written to
    * `workspaceSession` (which persists only `{openTabs, activeId}`), so it dies on reload with no migration
    * friction (the `highlightItemId` transient precedent). Grown ONLY from portal activation.
    */
   journey: JourneySlice;
   actions: {
      // -- Desktop (keep-alive) --
      /** Creates a brand-new character of `game`, appends it as a tab, activates it, and persists it. */
      createCharacterTab: (game: GameSystem) => void;
      /** Opens an existing/imported `character`; focuses its tab if already open, else appends + activates. */
      openCharacterTab: (character: Character, drawerItemId?: string) => void;
      /** Creates a brand-new board, appends it as a tab, hydrates its instance, and activates it. Desktop-only. */
      createBoardTab: () => Promise<void>;
      /** Opens board `boardId`; focuses its tab if already open, else hydrates + appends + activates. Desktop-only. */
      openBoardTab: (boardId: string) => Promise<void>;
      /** Creates a brand-new note, appends it as a tab, hydrates its instance, and activates it. Desktop-only. */
      createNoteTab: () => Promise<void>;
      /** Opens note `noteId`; focuses its tab if already open, else hydrates + appends + activates. Desktop-only. */
      openNoteTab: (noteId: string) => Promise<void>;
      /** Opens pdf `pdfId`; focuses its tab if already open, else hydrates + appends + activates. Read-only, desktop-only. */
      openPdfTab: (pdfId: string) => Promise<void>;
      /** Creates a brand-new map, appends it as a tab, and activates it. Desktop-only. */
      createMapTab: () => Promise<void>;
      /** Opens map `mapId`; focuses its tab if already open, else appends + activates (the store hydrates it). Desktop-only. */
      openMapTab: (mapId: string) => Promise<void>;
      /**
       * Drops the tab for root map `rootId` WITHOUT parking or discarding: clears the singleton if it holds this
       * map, removes the tab, and activates a neighbour (or the menu). Backs the reference-aware drawer delete,
       * which reaps the map rows itself; a no-op when no tab is open for the root. Desktop-only.
       */
      dropMapTab: (rootId: string) => void;
      /**
       * Mirrors a ROOT map rename onto its open tab's denormalized title and persists it. The deterministic
       * counterpart to the live subscription: the rename site calls this directly so the denorm updates even
       * when the tab is not active. No-op when no map tab has this id (a submap backs none). Desktop-only.
       */
      renameMapTab: (rootId: string, name: string) => void;
      /** Closes tab `id` (dispose + delete its record) and activates a neighbour, or the menu when none remain. */
      closeTab: (id: string) => void;
      /**
       * Closes tab `id` when it holds no unsaved work, else opens its unsaved-changes confirm. Its element
       * windows close first, so the edits they buffer count.
       */
      requestCloseTab: (id: string) => Promise<void>;
      /** Dismisses the unsaved-changes confirm, keeping the tab open and offering to reopen its windows. */
      cancelCloseTab: () => void;
      /** Convenience: requests the close of the currently active tab. */
      closeActiveTab: () => void;
      /** Activates an already-open tab by id WITHOUT disposing the previously active one (keep-alive). */
      setActiveTab: (id: string) => void;
      /** Moves the `fromId` tab to the position of `toId`, persisting the new order; active tab unchanged. */
      reorderTabs: (fromId: string, toId: string) => void;
      /** Sets tab `id`'s sheet zoom factor (clamped), persisting it. Non-undoable, like the board viewport. */
      setTabZoom: (id: string, zoom: number) => void;
      /** Desktop "Return to Menu": show the menu while KEEPING every open tab and its live instance. */
      deactivate: () => void;
      /**
       * Re-keys a live entity tab from `oldId` to `newId` across every id-keyed system (tab entry, active
       * pointer, journey trail, store registry + persistence handle) and reaps the old working rows. The
       * fork MUST have written `newId`'s working rows first; this hydrates the new instance from them,
       * disposes the old instance WITHOUT flushing (the fork already captured the latest state, and the old
       * rows are deleted so the original reverts to its saved drawer copy on reopen), and adopts the new id.
       * Undo history does NOT survive the re-key (see the implementation note). Desktop-only.
       */
      rekeyEntityTab: (kind: TabType, oldId: string, newId: string) => Promise<void>;

      // -- Portal trail (ephemeral journey) --
      /** Records a portal edge `from -> to` (the ONLY growth path). Pushed explicitly from portal activation. */
      pushJourney: (from: JourneyEntry, to: JourneyEntry) => void;
      /** Moves the trail marker to `index` (clamped) and returns the entry to reactivate. */
      goToJourneyIndex: (index: number) => JourneyEntry | null;
      /** Steps the marker one back (clamped) and returns the entry to reactivate. */
      journeyBack: () => JourneyEntry | null;
      /** Steps the marker one forward (clamped) and returns the entry to reactivate (a clicked forward crumb). */
      journeyForward: () => JourneyEntry | null;
      /** Drops a dead trail entry (closed + never-saved), detected at pop. */
      dropJourneyEntry: (entityId: string) => void;
      /** Dismisses the whole trail (the bar's close button) - the user is done with this dive. */
      clearJourney: () => void;

      // -- Mobile (bounded keep-alive) --
      /**
       * Mobile tab switch (character or note; boards can't host on mobile yet). Keep-alive: hydrates a cold tab
       * from storage BEFORE flipping the active pointer (so the surface never reads a null character/note), then
       * activates it, records it as most-recently active, and runs weighted eviction of the least-recently-active
       * resident tabs. A no-op for a board tab or the already-active tab. Latest-wins: a superseding switch abandons
       * this one without stealing the pointer.
       */
      mobileSetActiveTab: (id: string) => Promise<void>;
      /** Mobile open-or-focus: focuses an already-open character (keep-alive), else loads it as a new resident tab. */
      mobileOpenCharacter: (character: Character, drawerItemId?: string) => void;
      /** Mobile "New note": creates a note row and opens it as a new resident tab (append + activate + evict). */
      mobileCreateNoteTab: () => Promise<void>;
      /** Mobile open-or-focus a note: focuses an already-open note (keep-alive), else hydrates it as a new resident tab. */
      mobileOpenNoteTab: (noteId: string) => Promise<void>;
      /** Mobile "New character": builds a character of `game` and opens it as a new resident tab (append + activate + evict). */
      mobileCreateCharacterTab: (game: GameSystem) => void;
      /** Mobile "Import": re-ids the imported aggregate and opens it as a new resident tab (no drawer link, stays dirty). */
      mobileImportCharacterTab: (character: Character) => void;
      /** Mobile "Return to Menu": no-op on state. Keep-alive keeps every tab and live instance; the page shows the menu. */
      mobileReturnToMenu: () => void;
      /**
       * Mobile per-tab destructive close of tab `id`: tears down its instance by kind and deletes its working
       * record (a drawer-less note re-freezes its board references first), then prunes the tab + recency. When
       * the active tab is closed it lands on the nearest HOSTABLE neighbour - a character or note (right then
       * left), skipping desktop-only boards - hydrating it BEFORE the pointer flips so a cold neighbour never
       * lands a null surface; with no hostable neighbour it lands on the menu. Never flushes, so a save the
       * user wanted must complete BEFORE this runs.
       */
      mobileCloseTab: (id: string) => Promise<void>;
      /**
       * Mobile "Close Sheet": per-tab destructive close of the active tab (delegates to {@link mobileCloseTab}),
       * landing on a neighbour or the menu and deleting the working record. Never flushes, so a save the
       * user wanted must complete BEFORE this runs.
       */
      mobileCloseSheet: () => void;
      /**
       * Refreshes every character and note tab's denormalized dirty flag. A background tab's flag is only
       * captured on activation and eviction, so the switcher calls this before it reads them.
       */
      refreshMobileDirtyFlags: () => Promise<void>;
   };
}

/** Persists the current open tabs + active id to the workspace session. */
function persistWorkspace(): void {
   const { openTabs, activeTabId } = useTabManagerStore.getState();
   writeWorkspace({ openTabs, activeId: activeTabId });
}

// ==================
//  Active-pointer coordination (exactly one tab active across both registries)
// ==================

/*
 * Active-pointer coordination is a FIVE-way park: exactly one of the character / board / note /
 * pdf registries (or the singleton map store) is pointed at a real instance, and the others are
 * cleared (board/note/pdf to `null`, character to its menu fallback so no sheet shows, the map store
 * to `null`). Every activate-function below sets ALL FIVE pointers, so activating any kind can never
 * leave a stale surface from another kind still pointed at. Maps use a singleton store rather than a
 * registry, so its pointer is `useMapStore`'s `point()`.
 */

/** Points the singleton map store at `id`, or clears it with `null`. */
function pointActiveMap(id: string | null): void {
   useMapStore.getState().actions.point(id);
}

/** Activates a character: point the character registry at it, clear the board, note, pdf, AND map pointers. Pointer-only. */
function activateCharacterPointers(id: string): void {
   setActiveInstance(id);
   setActiveBoardInstance(null);
   setActiveNoteInstance(null);
   setActivePdfInstance(null);
   pointActiveMap(null);
}

/**
 * Activates a board: park the character registry on the menu fallback (so no sheet shows),
 * point the board registry at the board, and clear the note + pdf + map pointers. Pointer-only.
 */
function activateBoardPointers(id: string): void {
   getMenuFallbackInstance();
   setActiveInstance(SINGLE_ACTIVE_INSTANCE_ID);
   setActiveBoardInstance(id);
   setActiveNoteInstance(null);
   setActivePdfInstance(null);
   pointActiveMap(null);
}

/**
 * Activates a note: park the character registry on the menu fallback (so no sheet shows),
 * clear the board + pdf + map pointers, and point the note registry at the note. Pointer-only.
 */
function activateNotePointers(id: string): void {
   getMenuFallbackInstance();
   setActiveInstance(SINGLE_ACTIVE_INSTANCE_ID);
   setActiveBoardInstance(null);
   setActiveNoteInstance(id);
   setActivePdfInstance(null);
   pointActiveMap(null);
}

/**
 * Activates a pdf: park the character registry on the menu fallback (so no sheet shows),
 * clear the board + note + map pointers, and point the pdf registry at the pdf. Pointer-only.
 */
function activatePdfPointers(id: string): void {
   getMenuFallbackInstance();
   setActiveInstance(SINGLE_ACTIVE_INSTANCE_ID);
   setActiveBoardInstance(null);
   setActiveNoteInstance(null);
   setActivePdfInstance(id);
   pointActiveMap(null);
}

/**
 * Activates a map: park the character registry on the menu fallback (so no sheet shows), clear the
 * board + note + pdf pointers, and point the singleton map store at the map. Pointer-only.
 */
function activateMapPointers(id: string): void {
   getMenuFallbackInstance();
   setActiveInstance(SINGLE_ACTIVE_INSTANCE_ID);
   setActiveBoardInstance(null);
   setActiveNoteInstance(null);
   setActivePdfInstance(null);
   pointActiveMap(id);
}

/** Points every registry at the menu: character fallback, no board, no note, no pdf, no map. Pointer-only. */
function activateMenuPointers(): void {
   getMenuFallbackInstance();
   setActiveInstance(SINGLE_ACTIVE_INSTANCE_ID);
   setActiveBoardInstance(null);
   setActiveNoteInstance(null);
   setActivePdfInstance(null);
   pointActiveMap(null);
}

/** Applies the coordination rule for whichever kind `tab` is. Pointer-only. */
function activatePointersForTab(tab: OpenTab): void {
   if (tab.type === 'board') activateBoardPointers(tab.id);
   else if (tab.type === 'note') activateNotePointers(tab.id);
   else if (tab.type === 'pdf') activatePdfPointers(tab.id);
   else if (tab.type === 'map') activateMapPointers(tab.id);
   else activateCharacterPointers(tab.id);
}

/**
 * Re-points every registry at `tab` (or the menu when `null`), reusing the module-private three-way
 * park logic. Exposed for the tutorial demo teardown, which must restore whichever kind the user's
 * prior tab was without duplicating the park rules. Pointer-only: touches no tab or workspace state.
 */
export function restoreActivePointers(tab: OpenTab | null): void {
   if (tab) activatePointersForTab(tab);
   else activateMenuPointers();
}

/**
 * Points the active instance at the character `id`, appends a character tab for it when
 * not already open, marks it active, and persists the workspace. Keep-alive: this never
 * disposes the previously active instance.
 */
function appendAndActivate(id: string): void {
   activateCharacterPointers(id);
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.some((tab) => tab.id === id)
         ? state.openTabs
         : [...state.openTabs, { id, type: 'character' }],
      activeTabId: id,
   }));
   persistWorkspace();
}

/** Board counterpart of {@link appendAndActivate}: appends/focuses a board tab and activates it. */
function appendAndActivateBoard(id: string): void {
   activateBoardPointers(id);
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.some((tab) => tab.id === id)
         ? state.openTabs
         : [...state.openTabs, { id, type: 'board' }],
      activeTabId: id,
   }));
   persistWorkspace();
}

/** Note counterpart of {@link appendAndActivate}: appends/focuses a note tab and activates it. */
function appendAndActivateNote(id: string): void {
   activateNotePointers(id);
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.some((tab) => tab.id === id)
         ? state.openTabs
         : [...state.openTabs, { id, type: 'note' }],
      activeTabId: id,
   }));
   persistWorkspace();
}

/** Pdf counterpart of {@link appendAndActivate}: appends/focuses a pdf tab and activates it. */
function appendAndActivatePdf(id: string): void {
   activatePdfPointers(id);
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.some((tab) => tab.id === id)
         ? state.openTabs
         : [...state.openTabs, { id, type: 'pdf' }],
      activeTabId: id,
   }));
   persistWorkspace();
}

/**
 * Map counterpart of {@link appendAndActivate}: appends/focuses a map tab and activates it. The name is
 * denormalized onto the tab (`title`) so the tab strip can label a cold or not-yet-loaded map without a
 * per-tab live instance (the map store holds only the active map).
 */
function appendAndActivateMap(id: string, name: string): void {
   activateMapPointers(id);
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.some((tab) => tab.id === id)
         ? state.openTabs
         : [...state.openTabs, { id, type: 'map', title: name }],
      activeTabId: id,
   }));
   persistWorkspace();
}

/**
 * Removes tab `id` from `openTabs` and, when it was the active tab, activates its right neighbour (else the
 * left, else the menu), coordinating the pointers for whichever kind lands active. Assumes the caller has
 * already torn down `id`'s own instance/kind state. Shared by `closeTab` (after its per-kind teardown) and
 * the map drawer-delete drop.
 */
function dropTabAndReactivate(id: string): void {
   const { openTabs, activeTabId } = useTabManagerStore.getState();
   const index = openTabs.findIndex((tab) => tab.id === id);
   if (index === -1) return;
   const remaining = openTabs.filter((tab) => tab.id !== id);

   if (activeTabId !== id) {
      // Closed a background tab: the active one is untouched.
      useTabManagerStore.setState({ openTabs: remaining });
      persistWorkspace();
      return;
   }

   const nextTab = openTabs[index + 1] ?? openTabs[index - 1] ?? null;
   if (nextTab) {
      activatePointersForTab(nextTab);
      useTabManagerStore.setState({ openTabs: remaining, activeTabId: nextTab.id });
   } else {
      activateMenuPointers();
      useTabManagerStore.setState({ openTabs: remaining, activeTabId: null });
   }
   persistWorkspace();
}

/**
 * Closes the element windows owned by character or board `id` and reports them in one toast, along with any its
 * close request already closed, with no Reopen
 * since the owner is going away. Each window flushes its buffered edits on unmount. Called plainly before the
 * owner is disposed, the windows unmount on the next render, when the owner is gone from its registry, so the
 * flush finds no instance and drops. Wrapped in `flushSync` while the owner is alive, the flush lands first.
 */
export function closeOwnedElementWindows(id: string, type: TabType): void {
   if (!ownsElementWindows(type)) return;
   const closed = [...takeClosedWindows(id), ...useElementWindowStore.getState().actions.closeWhere(ownedBy(id))];
   if (closed.length > 0) notifyOwnerWindowsClosed(closed.length, windowOwnerName(id, type));
}

/** Only a character or a board can own element windows. */
const ownsElementWindows = (type: TabType): boolean => type === 'character' || type === 'board';

/** The owner's live name, as the closed-windows toast shows it. */
function windowOwnerName(id: string, type: TabType): WindowOwnerName {
   return type === 'board'
      ? { kind: 'board', name: peekBoardInstance(id)?.getState().name }
      : { kind: 'sheet', name: peekInstance(id)?.getState().character?.name };
}

/**
 * Points both registries at the menu and nulls `activeTabId`, KEEPING `openTabs` and
 * every live instance. Shared by the desktop `deactivate` action and (after disposing
 * the live character) the mobile return-to-menu.
 */
function deactivateToMenu(): void {
   activateMenuPointers();
   useTabManagerStore.setState({ activeTabId: null });
   persistWorkspace();
}

// ==================
//  Mobile bounded keep-alive (LRU recency + weighted eviction)
// ==================

/*
 * Mobile moves OFF the single-live policy onto desktop-style keep-alive, but MEMORY-BOUNDED:
 * a capped resident set of live character instances, with safe eviction of the least-recently-active
 * tabs. Safety rests on a mount fact: on mobile only the ACTIVE tab's surface is mounted, so any
 * non-active tab already flushed its edit buffers into its still-attached store on unmount - evicting
 * it is synchronously safe. It is enforced as a POLICY INVARIANT, not a scheduling trick:
 *
 *   Eviction never targets the active tab (LRU index 0) nor the immediately-previous tab (index 1).
 *   Previous is protected because framer-motion keeps the outgoing surface mounted through its slide-out;
 *   everything below index 1 unmounted a full switch cycle ago.
 *
 * Evict != Close. Evict flushes, disposes the live instance, and drops it from the recency memory, but
 * KEEPS the durable record AND the `openTabs` entry (the tab goes "cold" and rehydrates on next visit via
 * the same path a boot-dormant tab uses). Only undo history evaporates - never data, and the dirty flag is
 * derived again on rehydrate.
 */

/** Resident instance budget (summed tab weight). Notes weigh 2; boards will weigh more once mobile hosts them. */
const MOBILE_RESIDENT_BUDGET = 5;

/** Test-only budget override; `null` means use {@link MOBILE_RESIDENT_BUDGET}. */
let mobileResidentBudgetOverride: number | null = null;

function residentBudget(): number {
   return mobileResidentBudgetOverride ?? MOBILE_RESIDENT_BUDGET;
}

/** Recency memory: live resident tab ids (character + note), MOST-RECENTLY-ACTIVE FIRST. Empty/unused on desktop. */
let mobileLruOrder: string[] = [];

/** Monotonic guard so a superseding {@link TabManagerState.actions.mobileSetActiveTab} wins (latest-wins). */
let mobileSwitchToken = 0;

/** Moves `id` to the front of the recency order (most-recently-active). */
function touchLru(id: string): void {
   mobileLruOrder = [id, ...mobileLruOrder.filter((existing) => existing !== id)];
}

/** Removes `id` from the recency order. */
function dropLru(id: string): void {
   mobileLruOrder = mobileLruOrder.filter((existing) => existing !== id);
}

/** Resident weight of a tab: notes weigh 2 (heavier: cover + inline images), characters 1. */
function tabWeight(tab: OpenTab): number {
   return tab.type === 'note' ? 2 : 1;
}

/** The `OpenTab` for `id`, or a synthetic character stand-in when the tab is momentarily absent. */
function tabForId(id: string): OpenTab {
   return useTabManagerStore.getState().openTabs.find((tab) => tab.id === id) ?? { id, type: 'character' };
}

/** Every live resident instance id across the mobile-hosted registries (board hosting is a later seam). */
function residentInstanceIds(): string[] {
   return [...getCharacterInstanceIds(), ...getNoteInstanceIds()];
}

/**
 * The recency order reconciled against the actually-live instances: drops disposed ids and
 * appends any live id missing from the memory (defensive), self-healing `mobileLruOrder` in the process.
 * The registries are the source of truth for what is resident; this only orders it by recency.
 */
function residentLruOrder(): string[] {
   const liveIds = residentInstanceIds();
   const liveSet = new Set(liveIds);
   const ordered = mobileLruOrder.filter((id) => liveSet.has(id));
   for (const id of liveIds) if (!ordered.includes(id)) ordered.push(id);
   mobileLruOrder = ordered;
   return ordered;
}

/**
 * Ids to evict, TAIL-FIRST (least-recently-active), excluding the active tab (index 0) and the
 * immediately-previous tab (index 1), until the summed weight of the remaining resident set is within budget.
 */
function selectMobileEvictionCandidates(): string[] {
   const order = residentLruOrder();
   const protectedCount = Math.min(2, order.length);
   const budget = residentBudget();
   let weight = order.reduce((sum, id) => sum + tabWeight(tabForId(id)), 0);

   const candidates: string[] = [];
   for (let i = order.length - 1; i >= protectedCount && weight > budget; i--) {
      candidates.push(order[i]);
      weight -= tabWeight(tabForId(order[i]));
   }
   return candidates;
}

/**
 * Safe eviction of one resident tab: capture its last-known denorm BEFORE it goes cold, tear down its
 * live instance by kind (a note flushes its pending save then disposes; a character flushes and detaches
 * its handle), drop it from recency, and persist. The durable record and the `openTabs` entry stay - only
 * the instance (with its undo history) is dropped.
 */
function evictInstance(tab: OpenTab): void {
   refreshTabDenorm(tab.id);
   if (tab.type === 'note') {
      getOrCreateNoteInstance(tab.id).getState().actions.flush();
      disposeNoteInstance(tab.id);
   } else {
      detachPersistenceHandle(tab.id);
      disposeInstance(tab.id);
   }
   dropLru(tab.id);
   persistWorkspace();
}

/** Evicts every over-budget candidate. */
function runMobileEviction(): void {
   for (const id of selectMobileEvictionCandidates()) {
      evictInstance(tabForId(id));
   }
}

/**
 * Refreshes the denormalized display fields on tab `id` from its live instance. A cold tab (no
 * instance, or an instance with a null document) keeps its last-known denorm untouched. Type-aware:
 * a note takes its title from `note.title` and carries no game; a map takes its name from the singleton
 * store only while it is the resident one and carries no game; a character takes name + game.
 */
function refreshTabDenorm(id: string): void {
   const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id);
   if (!tab) return;

   if (tab.type === 'map') {
      // The singleton holds only the active map, so a cold map tab (not the resident one) keeps its
      // last-known title. Maps carry no game.
      const store = useMapStore.getState();
      if (store.activeMapId !== id || !store.map) return;
      const name = store.map.name;
      useTabManagerStore.setState((current) => ({
         openTabs: current.openTabs.map((openTab) =>
            openTab.id === id ? { ...openTab, title: name, game: undefined } : openTab,
         ),
      }));
      return;
   }

   if (tab.type === 'note') {
      const state = peekNoteInstance(id)?.getState();
      const note = state?.note;
      if (!note) return;
      const dirty = state!.hasUnsavedChanges;
      useTabManagerStore.setState((current) => ({
         openTabs: current.openTabs.map((openTab) =>
            openTab.id === id ? { ...openTab, title: note.title, game: undefined, dirty } : openTab,
         ),
      }));
      return;
   }

   const character = peekInstance(id)?.getState().character;
   if (!character) return;
   const dirty = peekInstance(id)!.getState().hasUnsavedChanges;
   useTabManagerStore.setState((current) => ({
      openTabs: current.openTabs.map((openTab) =>
         openTab.id === id ? { ...openTab, title: character.name, game: character.game, dirty } : openTab,
      ),
   }));
}

/**
 * Mobile: attach a handle to a freshly loaded character instance, append + activate its tab, seed its
 * recency + denorm, persist, and run eviction. Shared by the open-new / new / import paths.
 */
function mobileAppendCharacterTab(character: Character, drawerItemId?: string): void {
   const instance = getOrCreateInstance(character.id);
   attachPersistenceHandle(character.id, instance);
   instance.getState().actions.loadCharacter(character, drawerItemId);
   // From the drawer: matches its saved copy, so it starts clean. New/import (no link): stays dirty.
   if (drawerItemId) instance.getState().actions.setHasUnsavedChanges(false);
   appendAndActivate(character.id);
   touchLru(character.id);
   refreshTabDenorm(character.id);
   persistWorkspace();
   runMobileEviction();
}

/**
 * Mobile: append + activate an already-hydrated note tab, seed its recency + denorm, persist, and run
 * eviction. Shared by the create-new / open paths (the caller hydrates the instance first).
 */
function mobileAppendNoteTab(noteId: string): void {
   appendAndActivateNote(noteId);
   touchLru(noteId);
   refreshTabDenorm(noteId);
   persistWorkspace();
   runMobileEviction();
}

/** Test-only override for the mobile resident budget. Pass `null` to restore the default. */
export function __setMobileResidentBudgetForTest(budget: number | null): void {
   mobileResidentBudgetOverride = budget;
}

/** Test-only reset of the mobile keep-alive module state (recency memory + budget override). */
export function __resetMobileKeepAliveForTest(): void {
   mobileLruOrder = [];
   mobileResidentBudgetOverride = null;
}

export const useTabManagerStore = create<TabManagerState>(() => ({
   openTabs: [],
   activeTabId: null,
   pendingCloseTabId: null,
   journey: EMPTY_JOURNEY,
   actions: {
      // ==================
      //  Desktop (keep-alive)
      // ==================
      createCharacterTab: (game) => {
         const character = buildNewCharacter(game);
         const instance = getOrCreateInstance(character.id);
         attachPersistenceHandle(character.id, instance);
         // Unguarded load: the handle's subscription autosaves the new character.
         instance.getState().actions.loadCharacter(character);
         appendAndActivate(character.id);
      },
      openCharacterTab: (character, drawerItemId) => {
         // Focus-or-add: an already-open character is focused, never reloaded (which
         // would clobber its unsaved edits and undo stack).
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === character.id)) {
            useTabManagerStore.getState().actions.setActiveTab(character.id);
            return;
         }
         const instance = getOrCreateInstance(character.id);
         attachPersistenceHandle(character.id, instance);
         // Unguarded load: drawer/import content becomes an autosaved working record.
         instance.getState().actions.loadCharacter(character, drawerItemId);
         // Opened from the drawer: it matches its saved copy, so it starts clean (the
         // change subscription dirties it on the first edit). An import (no link) stays dirty.
         if (drawerItemId) instance.getState().actions.setHasUnsavedChanges(false);
         appendAndActivate(character.id);
      },
      createBoardTab: async () => {
         // The board row must exist before we can key a tab/instance by its id.
         const board = await createBoard(DEFAULT_BOARD_NAME);
         const instance = getOrCreateBoardInstance(board.id);
         await instance.getState().actions.hydrate(board.id);
         appendAndActivateBoard(board.id);
      },
      openBoardTab: async (boardId) => {
         // Focus-or-add: an already-open board is focused, never re-hydrated.
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === boardId)) {
            useTabManagerStore.getState().actions.setActiveTab(boardId);
            return;
         }
         const instance = getOrCreateBoardInstance(boardId);
         await instance.getState().actions.hydrate(boardId);
         appendAndActivateBoard(boardId);
      },
      createNoteTab: async () => {
         // The note row must exist before we can key a tab/instance by its id.
         const note = await createNote();
         const instance = getOrCreateNoteInstance(note.id);
         await instance.getState().actions.hydrate(note.id);
         appendAndActivateNote(note.id);
      },
      openNoteTab: async (noteId) => {
         // Focus-or-add: an already-open note is focused, never re-hydrated (which would
         // clobber its unsaved edits).
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === noteId)) {
            useTabManagerStore.getState().actions.setActiveTab(noteId);
            return;
         }
         const instance = getOrCreateNoteInstance(noteId);
         await instance.getState().actions.hydrate(noteId);
         appendAndActivateNote(noteId);
      },
      openPdfTab: async (pdfId) => {
         // Focus-or-add: an already-open pdf is focused, never re-hydrated. A PDF is read-only, so
         // there is no create path - it always opens from an already-imported working row.
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === pdfId)) {
            useTabManagerStore.getState().actions.setActiveTab(pdfId);
            return;
         }
         const instance = getOrCreatePdfInstance(pdfId);
         // Show the tab (and the reader's loading state) BEFORE the slow parse, so opening a big rulebook
         // reads as "loading" rather than a frozen drag. `hydrate` fills the surface in once ready.
         appendAndActivatePdf(pdfId);
         await instance.getState().actions.hydrate(pdfId);
      },
      createMapTab: async () => {
         // The map row must exist before we can key a tab by its id. A new map is TRANSIENT: only its
         // `db.maps` rows exist, no drawer item, until the first Save mints one. Activating the tab points the
         // singleton map store at the id, which loads the (empty) node.
         const map = await createMap();
         appendAndActivateMap(map.id, map.name);
      },
      openMapTab: async (mapId) => {
         // Focus-or-add: an already-open map is focused, never re-pointed (a re-point would flush + reload).
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === mapId)) {
            useTabManagerStore.getState().actions.setActiveTab(mapId);
            return;
         }
         const map = await getMap(mapId);
         if (!map) return; // stale id: nothing to open
         appendAndActivateMap(mapId, map.name);
      },
      requestCloseTab: async (id) => {
         const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id);
         if (!tab) return;
         if (ownsElementWindows(tab.type)) closeWindowsBeforeCheck(id);
         if (await hasUnsavedWork(tab)) useTabManagerStore.setState({ pendingCloseTabId: id });
         else useTabManagerStore.getState().actions.closeTab(id);
      },
      cancelCloseTab: () => {
         const { openTabs, pendingCloseTabId } = useTabManagerStore.getState();
         useTabManagerStore.setState({ pendingCloseTabId: null });
         const tab = openTabs.find((openTab) => openTab.id === pendingCloseTabId);
         if (!tab) return;
         const closed = takeClosedWindows(tab.id);
         if (closed.length === 0) return;
         notifyOwnerWindowsClosed(closed.length, windowOwnerName(tab.id, tab.type), () => {
            if (useTabManagerStore.getState().openTabs.some((openTab) => openTab.id === tab.id)) reopenWindows(closed);
         });
      },
      closeTab: (id) => {
         const { openTabs, pendingCloseTabId } = useTabManagerStore.getState();
         if (pendingCloseTabId === id) useTabManagerStore.setState({ pendingCloseTabId: null });
         const closing = openTabs.find((tab) => tab.id === id);
         if (!closing) return;

         closeOwnedElementWindows(id, closing.type);

         // Closing is "for good": dispose the instance and delete the working record so
         // the store stays in sync with the open tabs. A drawer-saved copy survives and
         // reopens (boards: board-8); an unsaved one is gone. (Desktop only; mobile keeps it.)
         if (closing.type === 'board') {
            disposeBoardInstance(id);
            void deleteBoard(id).catch((error) => {
               console.error('Failed to delete closed board record:', error);
            });
         } else if (closing.type === 'note') {
            // A DRAWER-BACKED note's drawer item is the durable source, so its working row just reaps and any
            // board tile keeps resolving via the drawer item (a linked reference). A DRAWER-LESS (never-saved)
            // note has no such fallback, so before reaping we RE-FREEZE every board tile referencing it into a
            // self-contained copy carrying the note's latest content (the editor flushes on unmount, so the
            // in-memory `note` holds it) - the tile becomes a static copy (re-adoptable), nothing drawer-less
            // survives close, and the "linked" badge stays honest (shown only for a reachable source).
            const state = getOrCreateNoteInstance(id).getState();
            const drawerItemId = state.drawerItemId;
            const latestNote = state.note;
            disposeNoteInstance(id);
            if (drawerItemId) {
               void deleteNote(id).catch((error) => {
                  console.error('Failed to delete closed note record:', error);
               });
            } else {
               void (latestNote ? refreezeDrawerlessNoteReferences(id, latestNote) : Promise.resolve())
                  .then(() => deleteNote(id))
                  .catch((error) => { console.error('Failed to re-freeze/reap closed note record:', error); });
            }
         } else if (closing.type === 'pdf') {
            // Flush pending annotations to the drawer copy BEFORE reaping the working row, else a stroke
            // drawn inside the save debounce window is lost. `flush` reads doc + drawerItemId synchronously
            // and returns the save promise; dispose then tears down the pdf.js document (the flush already
            // captured the doc), and the reap waits for the flush to commit. The drawer copy is the durable
            // source and survives; the blob in `pdfAssets` is left for the GC to reclaim if unreferenced.
            const inst = peekPdfInstance(id);
            const flushed = inst ? inst.getState().actions.flush() : Promise.resolve();
            disposePdfInstance(id);
            void Promise.resolve(flushed)
               .then(() => deletePdf(id))
               .catch((error) => { console.error('Failed to flush/reap closed pdf record:', error); });
         } else if (closing.type === 'map') {
            // Clear the singleton if it holds this map, flushing its pending viewport; a background tab was
            // already flushed when parked on switch-away.
            if (useMapStore.getState().activeMapId === id) pointActiveMap(null);
            // Drop any captured descent so reopening this tab starts at the root, not a stale trail.
            useMapStore.getState().actions.forgetMapNav(id);
            // A SAVED map (a MAP item references its root) parks: reconcile the item name/date, subtree stays.
            // An UNSAVED map has no item and is discarded; the close request already took the user's
            // confirmation (or the subtree was empty and closed silently).
            void getMapItemIdMap()
               .then((itemIds) => (itemIds.get(id) ? reconcileMapItemOnPark(id) : deleteMapSubtree(id).then(reloadDrawerIfOpen)))
               .catch((error) => { console.error('Failed to park/discard closed map:', error); });
         } else {
            // Discard the handle WITHOUT flushing (no point saving what we delete).
            discardPersistenceHandle(id);
            disposeInstance(id);
            dropLru(id); // keep the mobile recency memory honest
            void deleteCharacter(id).catch((error) => {
               console.error('Failed to delete closed character record:', error);
            });
         }

         // Remove the tab and activate a neighbour (or the menu), coordinating pointers for its kind.
         dropTabAndReactivate(id);
      },
      dropMapTab: (rootId) => {
         const { openTabs } = useTabManagerStore.getState();
         if (!openTabs.some((tab) => tab.id === rootId)) return;
         // Clear the singleton if it holds this map, so the surface stops reading rows the delete is about to
         // reap; the neighbour/menu activation in `dropTabAndReactivate` re-points cleanly for either case.
         if (useMapStore.getState().activeMapId === rootId) pointActiveMap(null);
         // Drop any captured descent so reopening this tab starts at the root, not a stale trail.
         useMapStore.getState().actions.forgetMapNav(rootId);
         dropTabAndReactivate(rootId);
      },
      renameMapTab: (rootId, name) => {
         const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === rootId && openTab.type === 'map');
         if (!tab || tab.title === name) return;
         useTabManagerStore.setState((state) => ({
            openTabs: state.openTabs.map((openTab) =>
               openTab.id === rootId ? { ...openTab, title: name, game: undefined } : openTab,
            ),
         }));
         persistWorkspace();
      },
      closeActiveTab: () => {
         const { activeTabId } = useTabManagerStore.getState();
         if (activeTabId !== null) void useTabManagerStore.getState().actions.requestCloseTab(activeTabId);
      },
      setActiveTab: (id) => {
         const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id);
         if (!tab) return;

         if (tab.type === 'board') {
            const instance = getOrCreateBoardInstance(id);
            activateBoardPointers(id); // keep-alive: previous active instance is left intact
            useTabManagerStore.setState({ activeTabId: id });
            persistWorkspace();
            // Device-flip safety net: hydrate on demand if this board was never loaded.
            if (instance.getState().boardId === null) {
               void instance.getState().actions.hydrate(id);
            }
            return;
         }

         if (tab.type === 'note') {
            const instance = getOrCreateNoteInstance(id);
            activateNotePointers(id); // keep-alive: previous active instance is left intact
            useTabManagerStore.setState({ activeTabId: id });
            persistWorkspace();
            // Device-flip safety net: hydrate on demand if this note was never loaded.
            if (instance.getState().noteId === null) {
               void instance.getState().actions.hydrate(id);
            }
            return;
         }

         if (tab.type === 'pdf') {
            const instance = getOrCreatePdfInstance(id);
            activatePdfPointers(id); // keep-alive: previous active instance is left intact
            useTabManagerStore.setState({ activeTabId: id });
            persistWorkspace();
            // Hydrate on demand if this pdf was never loaded (a boot-restored tab activated for the
            // first time, or a device flip). `hydrate` is idempotent, so a re-activate is cheap.
            if (instance.getState().pdfId === null) {
               void hydratePdfInstanceFromStorage(id);
            }
            return;
         }

         if (tab.type === 'map') {
            // The singleton map store loads on point(); no per-tab instance to keep alive.
            activateMapPointers(id);
            useTabManagerStore.setState({ activeTabId: id });
            persistWorkspace();
            return;
         }

         const instance = getOrCreateInstance(id);
         activateCharacterPointers(id); // keep-alive: previous active instance is left intact
         useTabManagerStore.setState({ activeTabId: id });
         persistWorkspace();
         // Device-flip safety net: if this tab has no live character (e.g. the user
         // resized mobile->desktop without a reload, so mobile only hydrated the active
         // one), hydrate it from storage on demand. A reload otherwise reconciles it.
         if (instance.getState().character === null) {
            void hydrateInstanceFromStorage(id);
         }
      },
      reorderTabs: (fromId, toId) => {
         if (fromId === toId) return;
         const { openTabs } = useTabManagerStore.getState();
         const fromIndex = openTabs.findIndex((tab) => tab.id === fromId);
         const toIndex = openTabs.findIndex((tab) => tab.id === toId);
         if (fromIndex === -1 || toIndex === -1) return;

         const next = [...openTabs];
         const [moved] = next.splice(fromIndex, 1);
         next.splice(toIndex, 0, moved);
         // Order only, `activeTabId` and every instance are untouched.
         useTabManagerStore.setState({ openTabs: next });
         persistWorkspace();
      },
      setTabZoom: (id, zoom) => {
         const clamped = clampSheetZoom(zoom);
         useTabManagerStore.setState((state) => ({
            openTabs: state.openTabs.map((tab) => (tab.id === id ? { ...tab, zoom: clamped } : tab)),
         }));
         persistWorkspace();
      },
      deactivate: () => {
         // Desktop "Return to Menu": no disposal, tabs and instances stay live.
         deactivateToMenu();
      },

      rekeyEntityTab: async (kind, oldId, newId) => {
         if (oldId === newId) return;

         // Bring the NEW instance up from the working rows the fork just wrote (a character also gets
         // its persistence handle attached here). Undo history is intentionally NOT carried over: a
         // board's undo commands name the OLD item ids (re-minted by the fork, so they no longer exist),
         // and a character's zundo snapshots hold the OLD identity (undoing past the fork would restore -
         // and autosave - the old id, re-opening the very conflation the fork closes). A fresh hydrate
         // starts both stacks empty, which is the safe branch point for a "save an independent copy".
         await hydrateTabFromStorage({ id: newId, type: kind });
         // The fork is a save: the desktop files its drawer item after this, so the hydrate cannot see it yet.
         if (kind === 'board') getOrCreateBoardInstance(newId).getState().actions.setHasUnsavedChanges(false);
         else if (kind === 'note') getOrCreateNoteInstance(newId).getState().actions.setHasUnsavedChanges(false);
         else getOrCreateInstance(newId).getState().actions.setHasUnsavedChanges(false);

         const wasActive = useTabManagerStore.getState().activeTabId === oldId;
         useTabManagerStore.setState((state) => ({
            openTabs: state.openTabs.map((tab) => (tab.id === oldId ? { ...tab, id: newId } : tab)),
            activeTabId: wasActive ? newId : state.activeTabId,
            journey: rekeyJourneyEntity(state.journey, oldId, newId),
         }));
         // The fork takes the old tab's recency, so eviction still protects it as active or previous.
         mobileLruOrder = mobileLruOrder.map((id) => (id === oldId ? newId : id));
         // Point the registries at the new instance before disposing the old, so the active pointer is
         // never momentarily dangling (and disposing the old can't clear the freshly-set new pointer).
         if (wasActive) activatePointersForTab({ id: newId, type: kind });

         // Windows address the old id and the fork re-minted every element id, so they close for good.
         closeOwnedElementWindows(oldId, kind);

         // Tear down the OLD instance WITHOUT flushing. A character's handle is discarded (drop the pending
         // debounce, never write back to the old id / original drawer item); boards/notes just dispose.
         if (kind === 'board') disposeBoardInstance(oldId);
         else if (kind === 'note') disposeNoteInstance(oldId);
         else {
            discardPersistenceHandle(oldId);
            disposeInstance(oldId);
         }

         // Reap the old working rows: the original is a durable drawer item, so a reopen re-materializes it
         // from that saved copy (any pre-fork uncommitted edits stayed with the fork, by design).
         if (kind === 'board') await deleteBoard(oldId);
         else if (kind === 'note') await deleteNote(oldId);
         else await deleteCharacter(oldId);

         persistWorkspace();
      },

      // ==================
      //  Portal trail (ephemeral journey)
      // ==================
      // Thin wrappers over the pure `journey.ts` reducers; the slice is never persisted (see the file header).
      pushJourney: (from, to) => {
         useTabManagerStore.setState((state) => ({ journey: pushJourney(state.journey, from, to) }));
      },
      goToJourneyIndex: (index) => {
         const { slice, entry } = goToJourneyIndex(useTabManagerStore.getState().journey, index);
         useTabManagerStore.setState({ journey: slice });
         return entry;
      },
      journeyBack: () => {
         const { slice, entry } = journeyBack(useTabManagerStore.getState().journey);
         useTabManagerStore.setState({ journey: slice });
         return entry;
      },
      journeyForward: () => {
         const { slice, entry } = journeyForward(useTabManagerStore.getState().journey);
         useTabManagerStore.setState({ journey: slice });
         return entry;
      },
      dropJourneyEntry: (entityId) => {
         useTabManagerStore.setState((state) => ({ journey: dropJourneyEntry(state.journey, entityId) }));
      },
      clearJourney: () => {
         useTabManagerStore.setState({ journey: EMPTY_JOURNEY });
      },

      // ==================
      //  Mobile (bounded keep-alive)
      // ==================
      mobileSetActiveTab: async (id) => {
         const { openTabs, activeTabId } = useTabManagerStore.getState();
         const tab = openTabs.find((openTab) => openTab.id === id);
         if (!tab || tab.type === 'board' || tab.type === 'pdf' || tab.type === 'map') return; // boards + pdfs + maps can't host on mobile yet (later seam)
         if (activeTabId === id) return; // already active (the UI handles a pure dismiss)

         const token = ++mobileSwitchToken;

         if (tab.type === 'note') {
            // Note branch: mirrors the character hydrate-before-flip, keyed on the note's own cold check.
            const instance = getOrCreateNoteInstance(id);
            if (instance.getState().noteId === null) {
               // Cold tab: hydrate from storage BEFORE flipping the pointer, so the surface never reads a
               // null note. The flip and the pointer move happen only after this resolves.
               const ok = await hydrateNoteInstanceFromStorage(id);
               if (!ok) {
                  // Stale tab (record gone): drop the empty instance we just materialized so it never counts
                  // as a resident, and leave the tab entry for the UI to reconcile.
                  disposeNoteInstance(id);
                  return;
               }
               if (token !== mobileSwitchToken) return; // a newer switch won; leave this hydrated instance for eviction
            }
            activateNotePointers(id);
            touchLru(id);
            useTabManagerStore.setState({ activeTabId: id });
            refreshTabDenorm(id);
            persistWorkspace();
            runMobileEviction(); // protects the new active (idx 0) + previous (idx 1)
            return;
         }

         const instance = getOrCreateInstance(id);
         if (instance.getState().character === null) {
            // Cold tab: hydrate from storage BEFORE flipping the pointer, so the sheet never reads a null
            // character and bounces to the menu. The flip and the pointer move happen only after this resolves.
            const ok = await hydrateInstanceFromStorage(id);
            if (!ok) {
               // Stale tab (record gone): drop the empty instance we just materialized so it never counts
               // as a resident, and leave the tab entry for the UI to reconcile.
               disposeInstance(id);
               return;
            }
            if (token !== mobileSwitchToken) return; // a newer switch won; leave this hydrated instance for eviction
         }
         activateCharacterPointers(id);
         touchLru(id);
         useTabManagerStore.setState({ activeTabId: id });
         refreshTabDenorm(id);
         persistWorkspace();
         runMobileEviction(); // protects the new active (idx 0) + previous (idx 1)
      },
      mobileOpenCharacter: (character, drawerItemId) => {
         const { openTabs, activeTabId } = useTabManagerStore.getState();
         if (activeTabId === character.id) return; // already active
         // Focus-or-add: an already-open character is focused (keep-alive), never reloaded.
         if (openTabs.some((tab) => tab.id === character.id)) {
            void useTabManagerStore.getState().actions.mobileSetActiveTab(character.id);
            return;
         }
         mobileAppendCharacterTab(character, drawerItemId);
      },
      mobileCreateNoteTab: async () => {
         // The note row must exist before we can key a tab/instance by its id.
         const note = await createNote();
         const instance = getOrCreateNoteInstance(note.id);
         await instance.getState().actions.hydrate(note.id);
         mobileAppendNoteTab(note.id);
      },
      mobileOpenNoteTab: async (noteId) => {
         const { openTabs, activeTabId } = useTabManagerStore.getState();
         if (activeTabId === noteId) return; // already active
         // Focus-or-add: an already-open note is focused (keep-alive), never re-hydrated.
         if (openTabs.some((tab) => tab.id === noteId)) {
            await useTabManagerStore.getState().actions.mobileSetActiveTab(noteId);
            return;
         }
         const instance = getOrCreateNoteInstance(noteId);
         await instance.getState().actions.hydrate(noteId);
         mobileAppendNoteTab(noteId);
      },
      mobileCreateCharacterTab: (game) => {
         // Opens a brand-new character as a new resident tab (keep-alive; the previous tabs stay live within budget).
         mobileAppendCharacterTab(buildNewCharacter(game));
      },
      mobileImportCharacterTab: (character) => {
         // An import is a fresh identity: re-id the whole aggregate (new character/card/journal ids,
         // sheetLayout remapped, journal pages/bookmarks + asset hashes preserved, drawer link cleared),
         // then open it as a new resident tab (no drawer link, so it starts dirty).
         mobileAppendCharacterTab(reIdCharacterAggregate(character));
      },
      mobileReturnToMenu: () => {
         // Keep-alive: no state change. The page's own navigation shows the menu; tabs and live instances stay put.
      },
      mobileCloseTab: async (id) => {
         const { openTabs, activeTabId } = useTabManagerStore.getState();
         const index = openTabs.findIndex((tab) => tab.id === id);
         if (index === -1) return;
         const closing = openTabs[index];
         const wasActive = activeTabId === id;
         // Landing neighbour picked BEFORE removal: nearest HOSTABLE tab (right then left), skipping the
         // desktop-only board + pdf tabs a mobile workspace can't host. A note neighbour is a valid landing.
         const neighbour =
            [...openTabs.slice(index + 1), ...openTabs.slice(0, index).reverse()].find((tab) => tab.type !== 'board' && tab.type !== 'pdf' && tab.type !== 'map') ?? null;

         // Tear down the closing tab for good, by kind. Never flushes a character (no point saving what we
         // delete). For a note, copy the desktop split: a DRAWER-BACKED note's row just reaps (the drawer item
         // is the durable source); a DRAWER-LESS note first RE-FREEZES every board tile referencing it into a
         // self-contained copy of its latest content, then reaps - so nothing drawer-less survives close.
         if (closing.type === 'note') {
            const state = getOrCreateNoteInstance(id).getState();
            const drawerItemId = state.drawerItemId;
            const latestNote = state.note;
            disposeNoteInstance(id);
            if (drawerItemId) {
               void deleteNote(id).catch((error) => {
                  console.error('Failed to delete closed note record:', error);
               });
            } else {
               void (latestNote ? refreezeDrawerlessNoteReferences(id, latestNote) : Promise.resolve())
                  .then(() => deleteNote(id))
                  .catch((error) => { console.error('Failed to re-freeze/reap closed note record:', error); });
            }
         } else {
            discardPersistenceHandle(id);
            disposeInstance(id);
            void deleteCharacter(id).catch((error) => {
               console.error('Failed to delete closed character record:', error);
            });
         }
         dropLru(id);
         useTabManagerStore.setState({
            openTabs: openTabs.filter((tab) => tab.id !== id),
            activeTabId: wasActive ? null : activeTabId,
         });

         if (!wasActive) {
            // Closed a background tab: the active one is untouched.
            persistWorkspace();
            return;
         }
         if (neighbour) {
            // `activeTabId` is null now, so `mobileSetActiveTab` takes its hydrate-before-flip path - a cold
            // neighbour is loaded before the pointer moves, so the sheet never reads a null character.
            await useTabManagerStore.getState().actions.mobileSetActiveTab(neighbour.id);
         } else {
            // No character neighbour left: land on the menu (the page shows the menu on a null character).
            activateMenuPointers();
            persistWorkspace();
         }
      },
      mobileCloseSheet: () => {
         // Fire-and-forget the async per-tab close of the active tab so the callers' sync `() => void` sites
         // are unchanged. Deletes the record and lands on a neighbour or the menu; never flushes, so a
         // Save & Close must finish its save before calling this.
         const { activeTabId } = useTabManagerStore.getState();
         if (activeTabId !== null) void useTabManagerStore.getState().actions.mobileCloseTab(activeTabId);
      },
      refreshMobileDirtyFlags: async () => {
         const tabs = useTabManagerStore.getState().openTabs.filter((tab) => tab.type === 'character' || tab.type === 'note');
         const flags = new Map(await Promise.all(tabs.map(async (tab) => [tab.id, await hasUnsavedWork(tab)] as const)));
         useTabManagerStore.setState((state) => ({
            openTabs: state.openTabs.map((tab) => (flags.has(tab.id) ? { ...tab, dirty: flags.get(tab.id) } : tab)),
         }));
         persistWorkspace();
      },
   },
}));

/** Selector hook for the TabManager action bag (a stable reference). */
export const useTabManagerActions = () => useTabManagerStore((state) => state.actions);

// Keep an open map tab's denormalized title in sync with the DISPLAYED map node. Maps use a singleton store
// (only the displayed map is resident) and desktop tab switching never refreshes the denorm, so the displayed
// node's name mirrors onto the tab here. The tab is keyed by its lineage ROOT (== activeMapId); a submap's own
// id backs no tab, so descending writes the submap's name onto the root's tab and an inactive tab shows where
// its descent last was. Guarded on name/id change so viewport/scale patches that swap in a same-name node skip.
// Persists the change: the tab strip reads the live denorm, but the workspace session (the boot source) is
// written only on switch, so without this a descent or rename not followed by a switch reverts on reload.
// On reload every map tab opens at ROOT (the nav trail is in-memory): the active tab self-heals to the root
// name through boot's loadNode here, and a cold descended tab reconciles to its root name when next opened.
useMapStore.subscribe((state, prev) => {
   const node = state.map;
   if (!node) return; // skip the map:null mid-transition frame
   const rootId = state.activeMapId;
   if (!rootId) return;
   if (node.name === prev.map?.name && node.id === prev.map?.id) return;
   const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === rootId && openTab.type === 'map');
   if (!tab || tab.title === node.name) return;
   useTabManagerStore.setState((current) => ({
      openTabs: current.openTabs.map((openTab) =>
         openTab.id === rootId ? { ...openTab, title: node.name, game: undefined } : openTab,
      ),
   }));
   persistWorkspace();
});

/** The active tab's sheet zoom factor (default 1). Reactive. */
export const useActiveSheetZoom = (): number =>
   useTabManagerStore((state) => state.openTabs.find((tab) => tab.id === state.activeTabId)?.zoom ?? DEFAULT_SHEET_ZOOM);

/** Non-reactive read of the active tab's sheet zoom, for imperative math (e.g. resize deltas). */
export function getActiveSheetZoom(): number {
   const { openTabs, activeTabId } = useTabManagerStore.getState();
   return openTabs.find((tab) => tab.id === activeTabId)?.zoom ?? DEFAULT_SHEET_ZOOM;
}

/**
 * Describes the currently-active tab as a {@link JourneyEntry} (kind, id, live name), or `null` at the menu.
 * Read SYNCHRONOUSLY by portal activation to capture the trail's `from` origin BEFORE the async open flips the
 * active pointer. The name resolves from the tab's own live registry instance.
 */
export function getActiveTabJourneyEntry(): JourneyEntry | null {
   const { openTabs, activeTabId } = useTabManagerStore.getState();
   if (activeTabId === null) return null;
   const tab = openTabs.find((openTab) => openTab.id === activeTabId);
   if (!tab) return null;
   return { tabKind: tab.type, entityId: tab.id, name: resolveTabName(tab) };
}

/** The live display name for a tab, read from its own registry instance ('' when unresolved). */
function resolveTabName(tab: OpenTab): string {
   if (tab.type === 'board') return getOrCreateBoardInstance(tab.id).getState().name ?? '';
   if (tab.type === 'note') return getOrCreateNoteInstance(tab.id).getState().note?.title ?? '';
   if (tab.type === 'pdf') return getOrCreatePdfInstance(tab.id).getState().doc?.title ?? '';
   // The map store holds only the active map; a cold tab falls back to its denormalized title.
   if (tab.type === 'map') {
      const store = useMapStore.getState();
      return (store.activeMapId === tab.id ? store.map?.name : tab.title) ?? '';
   }
   return getOrCreateInstance(tab.id).getState().character?.name ?? '';
}

/**
 * Creates the instance for stored character `id`, attaches its handle, and hydrates
 * it from IndexedDB under the handle's guard (so the just-restored state is not
 * written straight back), with its unsaved flag derived from its drawer item. Does NOT
 * touch tab state or the active pointer, the boot loop manages ordering and activation.
 * Returns `false` when no record exists.
 */
async function hydrateInstanceFromStorage(id: string): Promise<boolean> {
   const record = await getCharacter(id);
   if (!record) return false;

   const harmonized = harmonizeData(record.character, 'FULL_CHARACTER_SHEET');
   const hasUnsavedChanges = await deriveUnsavedFlag({ kind: 'character', data: harmonized }, record.drawerItemId);
   const instance = getOrCreateInstance(id);
   const handle = attachPersistenceHandle(id, instance);
   handle.hydrate(harmonized, record.drawerItemId ?? undefined);
   // `loadCharacter` reads the link alone; the stored row may hold edits its drawer item does not.
   instance.getState().actions.setHasUnsavedChanges(hasUnsavedChanges);
   return true;
}

/**
 * Board counterpart of {@link hydrateInstanceFromStorage}: creates the board instance
 * and loads it from IndexedDB. Boards have no persistence handle (item mutations persist
 * via commands; the viewport saves inside the store). Returns `false` when no record
 * exists, so boot prunes a stale board tab.
 */
async function hydrateBoardInstanceFromStorage(id: string): Promise<boolean> {
   if (!(await loadBoard(id))) return false;
   const instance = getOrCreateBoardInstance(id);
   await instance.getState().actions.hydrate(id);
   return true;
}

/**
 * Note counterpart of {@link hydrateBoardInstanceFromStorage}: creates the note instance
 * and loads it from IndexedDB. Notes have no persistence handle (the note store
 * debounce-saves onto its row). Returns `false` when no record exists, so boot prunes a
 * stale note tab.
 */
async function hydrateNoteInstanceFromStorage(id: string): Promise<boolean> {
   if (!(await getNote(id))) return false;
   const instance = getOrCreateNoteInstance(id);
   await instance.getState().actions.hydrate(id);
   return true;
}

/**
 * Pdf counterpart of {@link hydrateNoteInstanceFromStorage}: creates the pdf instance and loads it
 * from IndexedDB (row + bytes + parse). A PDF is read-only, so there is no persistence handle.
 * Returns `false` when no working row exists, so boot prunes a stale pdf tab.
 */
async function hydratePdfInstanceFromStorage(id: string): Promise<boolean> {
   if (!(await getPdf(id))) return false;
   const instance = getOrCreatePdfInstance(id);
   await instance.getState().actions.hydrate(id);
   return true;
}

/**
 * Map counterpart of {@link hydratePdfInstanceFromStorage}: a pure existence check, so boot can prune a
 * stale map tab. It does NOT load the node - the singleton map store holds only ONE map and loads on
 * activation (`activateMapPointers`), so only the intended-active map tab pulls its data.
 */
async function hydrateMapInstanceFromStorage(id: string): Promise<boolean> {
   return (await getMap(id)) !== undefined;
}

/** Hydrates `tab` from storage by kind. Returns `false` when its record is missing. */
function hydrateTabFromStorage(tab: OpenTab): Promise<boolean> {
   if (tab.type === 'board') return hydrateBoardInstanceFromStorage(tab.id);
   if (tab.type === 'note') return hydrateNoteInstanceFromStorage(tab.id);
   if (tab.type === 'pdf') return hydratePdfInstanceFromStorage(tab.id);
   if (tab.type === 'map') return hydrateMapInstanceFromStorage(tab.id);
   return hydrateInstanceFromStorage(tab.id);
}

/**
 * Resolves the id boot should activate. A `null` stored active is intentional
 * (desktop "Return to Menu" deactivated while keeping tabs) and is preserved
 * as `null` (boot to the menu). A non-null-but-stale active (its tab is gone) falls
 * back to the first tab. Returns `null` when there are no tabs.
 */
function resolveIntendedActiveId(workspace: Workspace): string | null {
   if (workspace.activeId === null) return null; // deactivated: stay at the menu
   if (workspace.openTabs.some((tab) => tab.id === workspace.activeId)) return workspace.activeId;
   return workspace.openTabs[0]?.id ?? null; // stale active -> first tab
}

/**
 * Desktop boot: hydrate the intended-active tab FIRST and lift
 * the loading gate immediately, then hydrate the rest just behind it in order,
 * pruning any whose record is missing. Persists the pruned workspace.
 */
async function bootDesktop(workspace: Workspace): Promise<void> {
   const tabs = workspace.openTabs;
   const intendedActiveId = resolveIntendedActiveId(workspace);
   const intendedActiveTab = intendedActiveId !== null ? tabs.find((tab) => tab.id === intendedActiveId) ?? null : null;

   const survivors: OpenTab[] = [];

   if (intendedActiveTab && (await hydrateTabFromStorage(intendedActiveTab))) {
      survivors.push(intendedActiveTab);
      // Coordinate both pointers for whichever kind the intended-active tab is.
      activatePointersForTab(intendedActiveTab);
      useTabManagerStore.setState({ openTabs: [...survivors], activeTabId: intendedActiveTab.id });
   }
   // Active is ready (or there was nothing to restore): paint now; the rest follow.
   finishBootHydration();

   for (const tab of tabs) {
      if (tab.id === intendedActiveId) continue;
      if (await hydrateTabFromStorage(tab)) survivors.push(tab);
   }
   const ordered = tabs.filter((tab) => survivors.some((survivor) => survivor.id === tab.id));

   let activeId = useTabManagerStore.getState().activeTabId;
   if (activeId === null) {
      if (intendedActiveId !== null && ordered.length > 0) {
         // We intended to restore a tab but its record was stale -> first survivor.
         activatePointersForTab(ordered[0]);
         activeId = ordered[0].id;
      } else {
         // Deactivated (intended the menu), or nothing survived -> menu.
         activateMenuPointers();
      }
   }
   useTabManagerStore.setState({ openTabs: ordered, activeTabId: activeId });
   writeWorkspace({ openTabs: ordered, activeId });
}

/**
 * Mobile boot: preserve the full `openTabs` list (never prune the
 * shared desktop set) but hydrate ONLY the active tab's instance, leaving the others
 * as ids without live instances. Lands on the menu if the active record is missing.
 */
async function bootMobile(workspace: Workspace): Promise<void> {
   const tabs = workspace.openTabs;
   const intendedActiveId = resolveIntendedActiveId(workspace);
   const intendedActiveTab = intendedActiveId !== null ? tabs.find((tab) => tab.id === intendedActiveId) ?? null : null;

   let activeId: string | null = null;
   // Boards + pdfs + maps can't host on mobile yet: never hydrate or activate one (it stays a dormant id
   // in `openTabs`, and one intended-active lands on the menu). A character or note intended-active
   // hydrates and activates via the shared per-kind dispatch.
   if (
      (intendedActiveTab?.type === 'character' || intendedActiveTab?.type === 'note') &&
      (await hydrateTabFromStorage(intendedActiveTab))
   ) {
      activeId = intendedActiveTab.id;
      activatePointersForTab(intendedActiveTab);
   } else {
      activateMenuPointers();
   }
   finishBootHydration();

   useTabManagerStore.setState({ openTabs: tabs, activeTabId: activeId });
   // Boot hydrates only the active tab, so it is the sole resident; seed the recency memory + its denorm.
   mobileLruOrder = activeId ? [activeId] : [];
   if (activeId) refreshTabDenorm(activeId);
   writeWorkspace({ openTabs: useTabManagerStore.getState().openTabs, activeId });
}

/**
 * Boot step run by `AppStartManager` after the character migration: restore the
 * workspace, platform-aware (desktop hydrates all tabs active-first; mobile hydrates
 * only the active one). The device check is non-hook (boot runs outside
 * React). Always lifts the boot loading gate (the inner boots lift it early; the
 * `finally` is the safety net), so first paint resolves to the active sheet or the
 * menu without a flash.
 */
export async function runCharacterBoot(): Promise<void> {
   try {
      const workspace = readWorkspace();
      if (getEffectiveDeviceType() === 'mobile') {
         await bootMobile(workspace);
      } else {
         await bootDesktop(workspace);
      }
   } finally {
      finishBootHydration();
   }
}
