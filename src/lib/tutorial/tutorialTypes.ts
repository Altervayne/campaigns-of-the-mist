// -- Type Imports --
import type { LucideIcon } from 'lucide-react';
import type { BoardAction } from '@/lib/stores/appGeneralStateStore';
import type { MapTool, RegionKind } from '@/lib/stores/mapStore';
import type { MobileNavAction } from '@/lib/mobile/mobileNavTypes';

export type TutorialPlatform = 'mobile' | 'desktop';
export type TutorialSystem =
   | 'onboarding'
   | 'navigation'
   | 'sheet'
   | 'board'
   | 'notes'
   | 'portals'
   | 'drawer'
   | 'themes'
   | 'palette'
   | 'maps';
export type TutorialPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';

/** How far a directional cue travels. */
export type TutorialGestureCueIntensity = 'subtle' | 'normal' | 'wide';

/**
 * A looping touch-gesture hint. `direction` is only meaningful for swipe / drag / press-drag / scroll.
 *
 * `press-drag` is the compound gesture: press and hold, THEN drag. It is what the touch drag sensors
 * actually require on the sortable surfaces - a plain `drag` there teaches a gesture that does nothing,
 * because a drag with no dwell never arms.
 */
export type TutorialGestureCue = {
   kind: 'tap' | 'long-press' | 'swipe' | 'drag' | 'press-drag' | 'scroll';
   direction?: 'up' | 'down' | 'left' | 'right';
   /**
    * Travel amplitude of the directional loops (swipe / drag / press-drag / scroll). Default 'normal'.
    * A no-op for tap / long-press - they have no travel.
    */
   intensity?: TutorialGestureCueIntensity;
};

/**
 * A named, serializable app-drive descriptor. Resolved fresh against the live stores at
 * dispatch time (see {@link ./runTutorialAction}) - a definition never captures a setter,
 * so it stays static data and survives component refactors. Only idempotent, harmless
 * verbs live here: focus-or-open an existing tab, toggle a flag, open a dialog. Nothing
 * that writes a new record (the engine performs zero repository writes).
 */
/**
 * A serializable drive for the map singleton (the demo map tab). Resolved fresh against `useMapStore` at
 * dispatch. Only idempotent, harmless verbs: set a tool/mode/shape, arm a legend type, request a fit, clear
 * a selection or the open detail windows, descend into a demo region by id, or ascend back to the tab root.
 * Nothing writes a new record.
 */
export type MapTutorialAction =
   | { kind: 'setTool'; tool: MapTool }
   | { kind: 'setMapMode'; mode: 'view' | 'edit' }
   | { kind: 'setRegionKind'; regionKind: RegionKind }
   | { kind: 'armLegendKey'; key: string | null }
   | { kind: 'requestFit' }
   | { kind: 'clearSelection' }
   | { kind: 'closeAllPlaces' }
   | { kind: 'enterRegion'; regionId: string }
   | { kind: 'goToRoot' };

export type TutorialAction =
   | { type: 'openBoardTab'; boardId: string }
   | { type: 'openNoteTab'; noteId: string }
   | { type: 'setActiveTab'; tabId: string }
   | { type: 'deactivateToMenu' }
   | { type: 'setEditing'; value: boolean }
   | { type: 'setDrawer'; mode: 'closed' | 'open' | 'expanded' }
   | { type: 'setNavigator'; open: boolean }
   | { type: 'setLayersPanel'; open: boolean }
   | { type: 'setDiceTray'; open: boolean }
   | { type: 'setCommandPalette'; open: boolean }
   | { type: 'openSettings'; section?: string }
   | { type: 'closeSettings' }
   | { type: 'setSettingsSection'; section: string }
   | { type: 'clearJourney' }
   | { type: 'board'; action: BoardAction }
   | { type: 'map'; action: MapTutorialAction }
   | { type: 'mobileNav'; action: MobileNavAction };

/** How a gated step detects the user's real action. */
export type AdvanceSignal =
   /** Watch app state: advance when the predicate (read fresh against the stores) flips true. */
   | { kind: 'store'; predicate: () => boolean }
   /** Watch a UI-only gesture on the resolved anchor with no state signal (default `click`). */
   | { kind: 'dom-event'; event?: string };

/** The hybrid advance mode, authored per step. */
export type TutorialAdvance =
   /** Driven/read step: the user reads and clicks Next. Never auto-advances. */
   | { on: 'next-click' }
   /** Gated step: the user's real action advances; no Next button. */
   | { on: 'user-action'; signal: AdvanceSignal }
   /** A pure self-advancing beat. Rare. */
   | { on: 'auto'; afterMs?: number };

export interface TutorialStep {
   id: string;
   /** `data-tutorial="<key>"` target. Absent means a centered/modal step. */
   anchorKey?: string;
   titleKey: string;
   bodyKey: string;
   placement?: TutorialPlacement;
   highlightPadding?: number;
   /** An optional looping gesture hint drawn at the anchor: teaches the raw touch gesture the step invites
    *  (long-press / swipe / drag / press-drag / tap / scroll) that a static coach-mark can't convey. Purely
    *  decorative -
    *  never intercepts the gesture (pointer-events-none) and reduced-motion falls back to a static glyph. */
   gestureCue?: TutorialGestureCue;
   /*
    * Step lifecycle hooks. Each runs its actions through `runTutorialAction` (store-fresh), awaited in
    * order. Nothing is ever auto-reversed: whatever a hook sets PERSISTS. Author `onArrive` to
    * IDEMPOTENTLY ensure the step's required state (e.g. "the drawer is open") so back-navigation
    * re-establishes it; put the cleanup that hands off to the next section in `onForward` / `onLeave`.
    */
   /** Runs when the step becomes active, entered from EITHER direction. */
   onArrive?: TutorialAction | TutorialAction[];
   /** Runs when the step is left, in EITHER direction (also on skip / exit / complete). */
   onLeave?: TutorialAction | TutorialAction[];
   /** Runs when leaving this step toward the NEXT step. */
   onForward?: TutorialAction | TutorialAction[];
   /** Runs when leaving this step toward the PREVIOUS step. */
   onBack?: TutorialAction | TutorialAction[];
   advance: TutorialAdvance;
   /** Overrides applied when the FAB nav shell is active: it exposes different controls than the bottom bar,
    *  so a beat may swap the anchor, copy, or the state its arrival establishes. Absent = the beat is identical
    *  in both shells. */
   fabMode?: Partial<Pick<TutorialStep, 'anchorKey' | 'titleKey' | 'bodyKey' | 'placement' | 'onArrive' | 'gestureCue' | 'interaction'>>;
   /** Restricts the beat to one mobile shell. Absent = it runs in both. The FAB's ring is a control the
    *  bottom bar simply does not have, so the beats that work it exist only there. */
   shell?: 'fab' | 'navbar';
   /** Overlay hit-testing. Gated steps require `anchor-only` so the real anchor is clickable. */
   interaction?: 'blocked' | 'anchor-only';
   /**
    * Full-screen veil (default `'dim'`). `'none'` renders no veil - coach-mark only, with just a
    * non-dimming ring at the anchor - so a dialog / dropdown / dice-tray / palette the user opened
    * stays lit and visible instead of buried under the dim. Pair with `interaction:'anchor-only'`.
    */
   scrim?: 'dim' | 'none';
   /** A missing anchor bails the tutorial when `true`, otherwise the step is skipped. */
   required?: boolean;
}

export interface TutorialDefinition {
   id: string;
   platform: TutorialPlatform;
   system: TutorialSystem;
   /** Name shown in the list row and the coach-mark header. */
   titleKey: string;
   /** One-line "what it teaches" for the list row. */
   teachKey: string;
   /** Per-tutorial glyph for the list row (consumed by the tutorials list). */
   icon?: LucideIcon;
   /**
    * When set, the engine seeds isolated demo content before the first step and discards it on exit.
    * `'note'` seeds a single throwaway note; `'portal-graph'` seeds a two-board-plus-note graph the Navigator
    * crawls; `'drawer'` seeds a read-only demo library the drawer reads through an in-memory overlay.
    */
   needsDemo?: 'character' | 'board' | 'note' | 'portal-graph' | 'drawer' | 'map';
   steps: TutorialStep[];
}
