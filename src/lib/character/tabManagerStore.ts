// -- Other Library Imports --
import { create } from 'zustand';

// -- Utils Imports --
import { DEFAULT_SHEET_ZOOM, clampSheetZoom } from './sheetZoom';
import { reIdCharacterAggregate } from './reIdCharacterAggregate';

// -- Store Imports --
import { buildNewCharacter } from '@/lib/stores/characterStore';

// -- Local Imports --
import { finishBootHydration } from './characterPersistence';
import { readWorkspace, writeWorkspace } from './workspaceSession';
import { getEffectiveDeviceType } from '@/hooks/useDeviceType';
import { ownedBy, useElementWindowStore } from '@/lib/stores/elementWindowStore';
import { notifyOwnerWindowsClosed } from '@/lib/elementWindow/elementWindowToasts';
import { closeWindowsBeforeCheck, reopenWindows, takeClosedWindows } from '@/lib/elementWindow/ownerWindowClose';
import { startCharacterInstance } from '@/lib/workspaceKind/characterKind';
import { WORKSPACE_KINDS, getWorkspaceKind, hasWorkspaceKind, listWorkspaceKinds } from '@/lib/workspaceKind/registry';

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
import type { TabLabel, WorkspaceKind } from '@/lib/workspaceKind/workspaceKind';
import type { TabType } from '@/lib/workspaceKind/tabTypes';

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
 * TAB KINDS: tabs are characters, boards, notes, pdfs, or maps. What differs between them lives in their
 * workspace-kind descriptors, so nothing here branches on a tab's type. A kind whose feature is not in the build
 * has no descriptor: its stored tabs stay in the session, unseen, and opening one does nothing.
 * Character/board/note/pdf live in separate registries; a map uses the singleton `mapStore` (only the
 * active map is ever resident).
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

export type { TabType };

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
   /** The tab a phone is loading in place of the active one it just closed, or `null`. Session-only. */
   mobileLandingTabId: string | null;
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

/** The stored tabs a desktop boot restores, in order, and the ids of those still waiting to join `openTabs`. */
let bootTabs: OpenTab[] = [];
let waitingBootTabIds = new Set<string>();

/**
 * Adds the tabs waiting on boot to `openTabs`. Each follows the tab it was stored after, or the nearest earlier
 * one still open, or comes first.
 */
function withWaitingBootTabs(openTabs: OpenTab[]): OpenTab[] {
   const merged = [...openTabs];
   let next = 0;
   for (const tab of bootTabs) {
      const index = merged.findIndex((openTab) => openTab.id === tab.id);
      if (index !== -1) next = index + 1;
      else if (waitingBootTabIds.has(tab.id)) merged.splice(next++, 0, tab);
   }
   return merged;
}

/** Persists the current open tabs + active id to the workspace session, with the tabs boot has yet to show. */
function persistWorkspace(): void {
   const { openTabs, activeTabId } = useTabManagerStore.getState();
   // A waiting tab opened by a link no longer waits, so closing it is final.
   for (const { id } of openTabs) waitingBootTabIds.delete(id);
   writeWorkspace({ openTabs: withWaitingBootTabs(openTabs), activeId: activeTabId }, hasWorkspaceKind);
}

// ==================
//  Active-pointer coordination (exactly one tab active across both registries)
// ==================

/*
 * Exactly one kind is pointed at a real instance, and every other is cleared: boards, notes, pdfs and the map
 * store to `null`, characters to their menu fallback, so no sheet shows. Each activation calls every kind once,
 * so it can never leave a stale surface from another kind still pointed at, and a move between two tabs of one
 * kind never passes through `null`.
 */

/** Points `active` at `id` and every other kind at nothing. Pointer-only. */
function activateKindPointers(active: WorkspaceKind | null, id: string | null): void {
   for (const kind of listWorkspaceKinds()) kind.activate(kind === active ? id : null);
}

/** Points every kind at the menu. Pointer-only. */
function activateMenuPointers(): void {
   activateKindPointers(null, null);
}

/** Applies the coordination rule for whichever kind `tab` is. Pointer-only. */
function activatePointersForTab(tab: OpenTab): void {
   activateKindPointers(getWorkspaceKind(tab.type), tab.id);
}

/**
 * Re-points every registry at `tab` (or the menu when `null`), reusing the module-private
 * park logic. Exposed for the tutorial demo teardown, which must restore whichever kind the user's
 * prior tab was without duplicating the park rules. Pointer-only: touches no tab or workspace state.
 */
export function restoreActivePointers(tab: OpenTab | null): void {
   if (tab) activatePointersForTab(tab);
   else activateMenuPointers();
}

/**
 * Points `kind` at `id`, appends a tab for it when not already open, marks it active, and persists the
 * workspace. A new tab starts with `label`. Keep-alive: this never disposes the previously active instance.
 */
function appendAndActivateKind(kind: WorkspaceKind, id: string, label?: TabLabel): void {
   activateKindPointers(kind, id);
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.some((tab) => tab.id === id)
         ? state.openTabs
         : [...state.openTabs, { id, type: kind.type, ...label }],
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

/** Whether closing `tab` would lose work. */
function isTabDirty(tab: OpenTab): Promise<boolean> {
   return getWorkspaceKind(tab.type)?.isDirty(tab.id) ?? Promise.resolve(false);
}

/**
 * Closes the element windows owned by `id`, when its kind can own any, and reports them in one toast, along
 * with any its close request already closed, with no Reopen
 * since the owner is going away. Each window flushes its buffered edits on unmount. Called plainly before the
 * owner is disposed, the windows unmount on the next render, when the owner is gone from its registry, so the
 * flush finds no instance and drops. Wrapped in `flushSync` while the owner is alive, the flush lands first.
 */
export function closeOwnedElementWindows(id: string, type: TabType): void {
   const windowOwner = getWorkspaceKind(type)?.windowOwner;
   if (!windowOwner) return;
   const closed = [...takeClosedWindows(id), ...useElementWindowStore.getState().actions.closeWhere(ownedBy(id))];
   if (closed.length > 0) notifyOwnerWindowsClosed(closed.length, windowOwner(id));
}

/**
 * Points both registries at the menu and nulls `activeTabId`, KEEPING `openTabs` and
 * every live instance. Shared by the desktop `deactivate` action and (after disposing
 * the live character) the mobile return-to-menu.
 */
function deactivateToMenu(): void {
   activateMenuPointers();
   useTabManagerStore.setState({ activeTabId: null, mobileLandingTabId: null });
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

/** Whether a phone can show `tab`; boards, pdfs, and maps stay dormant there. */
function canHostOnMobile(tab: OpenTab): boolean {
   return getWorkspaceKind(tab.type)?.supportedOnMobile ?? false;
}

/** Resident weight of a tab. */
function tabWeight(tab: OpenTab): number {
   return getWorkspaceKind(tab.type)?.mobileWeight ?? 0;
}

/** The `OpenTab` for `id`, or a synthetic character stand-in when the tab is momentarily absent. */
function tabForId(id: string): OpenTab {
   return useTabManagerStore.getState().openTabs.find((tab) => tab.id === id) ?? { id, type: 'character' };
}

/** Every live resident instance id across the mobile-hosted registries (board hosting is a later seam). */
function residentInstanceIds(): string[] {
   return listWorkspaceKinds().filter((kind) => kind.supportedOnMobile).flatMap((kind) => kind.instanceIds());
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
 * Safe eviction of one resident tab: capture its last-known denorm BEFORE it goes cold, flush and dispose its
 * live instance, drop it from recency, and persist. The durable record and the `openTabs` entry stay - only the
 * instance (with its undo history) is dropped.
 */
function evictInstance(tab: OpenTab): void {
   refreshTabDenorm(tab.id);
   const kind = getWorkspaceKind(tab.type);
   // The flush reads the document before it returns, so the instance can go while the write lands.
   void kind?.flush(tab.id);
   kind?.dispose(tab.id);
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
 * instance, or an instance with a null document) keeps its last-known denorm untouched.
 */
function refreshTabDenorm(id: string): void {
   const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id);
   if (!tab) return;

   const label = getWorkspaceKind(tab.type)?.tabLabel(id);
   if (!label) return;
   useTabManagerStore.setState((current) => ({
      openTabs: current.openTabs.map((openTab) => (openTab.id === id ? { ...openTab, ...label } : openTab)),
   }));
}

/**
 * Mirrors a changed `label` onto the open tab `id` of `kind`, and persists it: boot reads the session, which is
 * otherwise written only on a switch. A no-op when no such tab is open or its title already matches.
 */
function mirrorTabLabel(kind: WorkspaceKind, id: string, label: TabLabel): void {
   const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id && openTab.type === kind.type);
   if (!tab || tab.title === label.title) return;
   useTabManagerStore.setState((state) => ({
      openTabs: state.openTabs.map((openTab) => (openTab.id === id ? { ...openTab, ...label } : openTab)),
   }));
   persistWorkspace();
}

/** Mobile: bring up an in-memory character and open it as a new resident tab. */
function mobileAppendCharacterTab(character: Character, drawerItemId?: string): void {
   startCharacterInstance(character, drawerItemId);
   mobileAppendKindTab(WORKSPACE_KINDS.character, character.id);
}

/** Mobile: append + activate a registered kind's tab, seed its recency + denorm, persist, and run eviction. */
function mobileAppendKindTab(kind: WorkspaceKind, id: string): void {
   appendAndActivateKind(kind, id);
   touchLru(id);
   refreshTabDenorm(id);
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
   mobileLandingTabId: null,
   journey: EMPTY_JOURNEY,
   actions: {
      // ==================
      //  Desktop (keep-alive)
      // ==================
      createCharacterTab: (game) => {
         const character = buildNewCharacter(game);
         startCharacterInstance(character);
         appendAndActivateKind(WORKSPACE_KINDS.character, character.id);
      },
      openCharacterTab: (character, drawerItemId) => {
         // Focus-or-add: an already-open character is focused, never reloaded (which
         // would clobber its unsaved edits and undo stack).
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === character.id)) {
            useTabManagerStore.getState().actions.setActiveTab(character.id);
            return;
         }
         startCharacterInstance(character, drawerItemId);
         appendAndActivateKind(WORKSPACE_KINDS.character, character.id);
      },
      createBoardTab: async () => {
         const kind = WORKSPACE_KINDS.board;
         const id = await kind.create();
         await kind.open(id, () => appendAndActivateKind(kind, id));
      },
      openBoardTab: async (boardId) => {
         // Focus-or-add: an already-open board is focused, never re-hydrated.
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === boardId)) {
            useTabManagerStore.getState().actions.setActiveTab(boardId);
            return;
         }
         const kind = WORKSPACE_KINDS.board;
         await kind.open(boardId, () => appendAndActivateKind(kind, boardId));
      },
      createNoteTab: async () => {
         const kind = WORKSPACE_KINDS.note;
         const id = await kind.create();
         await kind.open(id, () => appendAndActivateKind(kind, id));
      },
      openNoteTab: async (noteId) => {
         // Focus-or-add: an already-open note is focused, never re-hydrated (which would
         // clobber its unsaved edits).
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === noteId)) {
            useTabManagerStore.getState().actions.setActiveTab(noteId);
            return;
         }
         const kind = WORKSPACE_KINDS.note;
         await kind.open(noteId, () => appendAndActivateKind(kind, noteId));
      },
      openPdfTab: async (pdfId) => {
         // Focus-or-add: an already-open pdf is focused, never re-hydrated. A PDF is read-only, so
         // there is no create path - it always opens from an already-imported working row.
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === pdfId)) {
            useTabManagerStore.getState().actions.setActiveTab(pdfId);
            return;
         }
         const kind = WORKSPACE_KINDS.pdf;
         if (!kind) return;
         await kind.open(pdfId, () => appendAndActivateKind(kind, pdfId));
      },
      createMapTab: async () => {
         // A new map is TRANSIENT: only its `db.maps` rows exist, no drawer item, until the first Save mints one.
         const kind = WORKSPACE_KINDS.map;
         if (!kind?.create) return;
         const id = await kind.create();
         await kind.open(id, (label) => appendAndActivateKind(kind, id, label));
      },
      openMapTab: async (mapId) => {
         // Focus-or-add: an already-open map is focused, which keeps the place the user descended to.
         if (useTabManagerStore.getState().openTabs.some((tab) => tab.id === mapId)) {
            useTabManagerStore.getState().actions.setActiveTab(mapId);
            return;
         }
         const kind = WORKSPACE_KINDS.map;
         if (!kind) return;
         // A stale id shows no tab.
         await kind.open(mapId, (label) => appendAndActivateKind(kind, mapId, label));
      },
      requestCloseTab: async (id) => {
         const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id);
         if (!tab) return;
         if (getWorkspaceKind(tab.type)?.windowOwner) closeWindowsBeforeCheck(id);
         if (await isTabDirty(tab)) useTabManagerStore.setState({ pendingCloseTabId: id });
         else useTabManagerStore.getState().actions.closeTab(id);
      },
      cancelCloseTab: () => {
         const { openTabs, pendingCloseTabId } = useTabManagerStore.getState();
         useTabManagerStore.setState({ pendingCloseTabId: null });
         const tab = openTabs.find((openTab) => openTab.id === pendingCloseTabId);
         if (!tab) return;
         const closed = takeClosedWindows(tab.id);
         const owner = getWorkspaceKind(tab.type)?.windowOwner?.(tab.id);
         if (closed.length === 0 || !owner) return;
         notifyOwnerWindowsClosed(closed.length, owner, () => {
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
         // reopens; an unsaved one is gone. (Desktop only; mobile keeps it.)
         void getWorkspaceKind(closing.type)?.close(id);
         dropLru(id); // keep the mobile recency memory honest

         // Remove the tab and activate a neighbour (or the menu), coordinating pointers for its kind.
         dropTabAndReactivate(id);
      },
      dropMapTab: (rootId) => {
         const { openTabs } = useTabManagerStore.getState();
         if (!openTabs.some((tab) => tab.id === rootId)) return;
         // Disposed first, so the surface stops reading rows the delete is about to reap.
         WORKSPACE_KINDS.map?.dispose(rootId);
         dropTabAndReactivate(rootId);
      },
      renameMapTab: (rootId, name) => {
         if (WORKSPACE_KINDS.map) mirrorTabLabel(WORKSPACE_KINDS.map, rootId, { title: name, game: undefined });
      },
      closeActiveTab: () => {
         const { activeTabId } = useTabManagerStore.getState();
         if (activeTabId !== null) void useTabManagerStore.getState().actions.requestCloseTab(activeTabId);
      },
      setActiveTab: (id) => {
         const tab = useTabManagerStore.getState().openTabs.find((openTab) => openTab.id === id);
         if (!tab) return;

         const kind = getWorkspaceKind(tab.type);
         if (!kind) return;
         kind.ensureInstance(id);
         activateKindPointers(kind, id); // keep-alive: previous active instance is left intact
         useTabManagerStore.setState({ activeTabId: id });
         persistWorkspace();
         // Device-flip safety net: load on demand if this tab was never loaded (e.g. a resize from mobile,
         // which hydrates only the active one). A reload otherwise reconciles it.
         if (!kind.isLoaded(id)) void kind.load(id);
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
         const registered = getWorkspaceKind(kind);
         if (!registered || oldId === newId) return;

         // Bring the NEW instance up from the working rows the fork just wrote (a character also gets
         // its persistence handle attached here). Undo history is intentionally NOT carried over: a
         // board's undo commands name the OLD item ids (re-minted by the fork, so they no longer exist),
         // and a character's zundo snapshots hold the OLD identity (undoing past the fork would restore -
         // and autosave - the old id, re-opening the very conflation the fork closes). A fresh hydrate
         // starts both stacks empty, which is the safe branch point for a "save an independent copy".
         await hydrateTabFromStorage({ id: newId, type: kind });
         // The fork is a save: the desktop files its drawer item after this, so the hydrate cannot see it yet.
         registered.markSaved(newId);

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

         // Tear down the OLD instance WITHOUT flushing, then reap its working rows. A character's handle is
         // discarded (drop the pending debounce, never write back to the old id / original drawer item). The
         // original is a durable drawer item, so a reopen re-materializes it from that saved copy (any pre-fork
         // uncommitted edits stayed with the fork, by design).
         await registered.discard(oldId);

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
         const kind = tab && getWorkspaceKind(tab.type);
         if (!kind?.supportedOnMobile) return; // boards + pdfs + maps can't host on mobile yet (later seam)
         if (activeTabId === id) return; // already active (the UI handles a pure dismiss)

         const token = ++mobileSwitchToken;

         kind.ensureInstance(id);
         if (!kind.isLoaded(id)) {
            // Cold tab: hydrate from storage BEFORE flipping the pointer, so the surface never reads a null
            // document and bounces to the menu. The flip and the pointer move happen only after this resolves.
            // A switch made while a phone is landing takes over from it.
            useTabManagerStore.setState((state) => (state.mobileLandingTabId === null ? state : { mobileLandingTabId: id }));
            const found = await kind.hydrate(id).catch((error) => {
               console.error('Failed to load a tab:', error);
               return false;
            });
            // A kind may swallow a failed read and leave its instance empty.
            if (!found || !kind.isLoaded(id)) {
               // Stale or unreadable tab: drop the empty instance we just materialized so it never counts
               // as a resident, and leave the tab entry for the UI to reconcile.
               kind.dispose(id);
               if (token === mobileSwitchToken && useTabManagerStore.getState().activeTabId === null) deactivateToMenu();
               return;
            }
            if (token !== mobileSwitchToken) return; // a newer switch won; leave this hydrated instance for eviction
         }
         activateKindPointers(kind, id);
         touchLru(id);
         useTabManagerStore.setState({ activeTabId: id, mobileLandingTabId: null });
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
         const kind = WORKSPACE_KINDS.note;
         const id = await kind.create();
         await kind.open(id, () => mobileAppendKindTab(kind, id));
      },
      mobileOpenNoteTab: async (noteId) => {
         const { openTabs, activeTabId } = useTabManagerStore.getState();
         if (activeTabId === noteId) return; // already active
         // Focus-or-add: an already-open note is focused (keep-alive), never re-hydrated.
         if (openTabs.some((tab) => tab.id === noteId)) {
            await useTabManagerStore.getState().actions.mobileSetActiveTab(noteId);
            return;
         }
         const kind = WORKSPACE_KINDS.note;
         await kind.open(noteId, () => mobileAppendKindTab(kind, noteId));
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
            [...openTabs.slice(index + 1), ...openTabs.slice(0, index).reverse()].find(canHostOnMobile) ?? null;

         // Tear down the closing tab for good. A desktop-only tab is dropped from the list and keeps its row.
         const kind = getWorkspaceKind(closing.type);
         if (kind?.supportedOnMobile) void kind.close(id);
         dropLru(id);
         useTabManagerStore.setState({
            openTabs: openTabs.filter((tab) => tab.id !== id),
            activeTabId: wasActive ? null : activeTabId,
            ...(wasActive && { mobileLandingTabId: neighbour?.id ?? null }),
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
         if (activeTabId === null) return;
         void useTabManagerStore.getState().actions.mobileCloseTab(activeTabId);
         // Close Sheet returns to the menu, so the page must not wait for a neighbour still loading.
         useTabManagerStore.setState({ mobileLandingTabId: null });
      },
      refreshMobileDirtyFlags: async () => {
         const tabs = useTabManagerStore.getState().openTabs.filter(canHostOnMobile);
         const flags = new Map(await Promise.all(tabs.map(async (tab) => [tab.id, await isTabDirty(tab)] as const)));
         useTabManagerStore.setState((state) => ({
            openTabs: state.openTabs.map((tab) => (flags.has(tab.id) ? { ...tab, dirty: flags.get(tab.id) } : tab)),
         }));
         persistWorkspace();
      },
   },
}));

/** Selector hook for the TabManager action bag (a stable reference). */
export const useTabManagerActions = () => useTabManagerStore((state) => state.actions);

// A kind that loads only its active tab leaves the strip to read the stored title, so a changed name is mirrored
// onto the tab here. A map reports the DISPLAYED node, so descending writes the submap's name onto the root's tab
// and a background tab shows where its descent last was. A reload opens every map at its root: the active tab
// takes the root's name back when it loads, and a background one when it is next opened.
for (const kind of listWorkspaceKinds()) kind.watchLabel?.((id, label) => mirrorTabLabel(kind, id, label));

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

/** The live display name for a tab ('' when unresolved). */
function resolveTabName(tab: OpenTab): string {
   return getWorkspaceKind(tab.type)?.readName(tab) ?? '';
}

/** Hydrates `tab` from storage by kind. Returns `false` when its record is missing. */
function hydrateTabFromStorage(tab: OpenTab): Promise<boolean> {
   return getWorkspaceKind(tab.type)?.hydrate(tab.id) ?? Promise.resolve(false);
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

   bootTabs = tabs;
   waitingBootTabIds = new Set(tabs.map((tab) => tab.id));

   if (intendedActiveTab) {
      if (await hydrateTabFromStorage(intendedActiveTab)) {
         // Coordinate both pointers for whichever kind the intended-active tab is.
         activatePointersForTab(intendedActiveTab);
         useTabManagerStore.setState({ openTabs: [intendedActiveTab], activeTabId: intendedActiveTab.id });
      }
      waitingBootTabIds.delete(intendedActiveTab.id);
   }
   // Active is ready (or there was nothing to restore): paint now; the rest follow.
   finishBootHydration();

   for (const tab of tabs) {
      // One the user opened meanwhile is loaded already.
      if (!waitingBootTabIds.has(tab.id)) continue;
      if (!(await hydrateTabFromStorage(tab))) waitingBootTabIds.delete(tab.id);
   }

   // The user may have opened, closed, moved or renamed tabs meanwhile, so the rest join the live list.
   const live = useTabManagerStore.getState();
   const openTabs = withWaitingBootTabs(live.openTabs);
   bootTabs = [];
   waitingBootTabIds.clear();

   let activeId = live.activeTabId;
   if (activeId === null) {
      if (intendedActiveId !== null && openTabs.length > 0 && !openTabs.some((tab) => tab.id === intendedActiveId)) {
         // The tab to restore was stale, or closed meanwhile -> first survivor.
         activatePointersForTab(openTabs[0]);
         activeId = openTabs[0].id;
      } else {
         // Deactivated, or nothing survived -> menu.
         activateMenuPointers();
      }
   }
   useTabManagerStore.setState({ openTabs, activeTabId: activeId });
   persistWorkspace();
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
      intendedActiveTab &&
      canHostOnMobile(intendedActiveTab) &&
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
   writeWorkspace({ openTabs: useTabManagerStore.getState().openTabs, activeId }, hasWorkspaceKind);
}

let inFlightBoot: Promise<void> | null = null;

/**
 * Boot step run by `AppStartManager` after the character migration: restore the
 * workspace, platform-aware (desktop hydrates all tabs active-first; mobile hydrates
 * only the active one). The device check is non-hook (boot runs outside
 * React). Always lifts the boot loading gate (the inner boots lift it early; the
 * `finally` is the safety net), so first paint resolves to the active sheet or the
 * menu without a flash.
 *
 * A call during a boot joins it: two at once would share the list of waiting tabs, and the one ending last would
 * store only the active tab. StrictMode makes that second call.
 */
export function runCharacterBoot(): Promise<void> {
   inFlightBoot ??= bootWorkspace().finally(() => {
      inFlightBoot = null;
   });
   return inFlightBoot;
}

async function bootWorkspace(): Promise<void> {
   try {
      const workspace = readWorkspace(hasWorkspaceKind);
      if (getEffectiveDeviceType() === 'mobile') {
         await bootMobile(workspace);
      } else {
         await bootDesktop(workspace);
      }
   } finally {
      finishBootHydration();
   }
}
