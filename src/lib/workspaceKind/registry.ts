// -- Local Imports --
import { boardKind } from './boardKind';
import { characterKind } from './characterKind';
import { noteKind } from './noteKind';
import { FEATURES } from '@features';

// -- Type Imports --
import type { FeatureTabType } from '@/features/feature';
import type { TabType } from '@/lib/character/tabManagerStore';
import type { UndoTarget } from '@/lib/elementWindow/elementWindowUndo';
import type { WorkspaceKind } from './workspaceKind';

type FeatureKinds = Partial<Record<FeatureTabType, WorkspaceKind>>;

const featureKinds: FeatureKinds = Object.fromEntries(FEATURES.map(({ kind }) => [kind.type, kind]));

/** The descriptor of every tab type this build has. One that belongs to a feature is absent without it. */
export const WORKSPACE_KINDS = {
   character: characterKind,
   board: boardKind,
   note: noteKind,
   ...featureKinds,
} satisfies Record<Exclude<TabType, FeatureTabType>, WorkspaceKind> & FeatureKinds;

/** The registered descriptors, in registry order. */
export function listWorkspaceKinds(): WorkspaceKind[] {
   return Object.values(WORKSPACE_KINDS);
}

/** The descriptor for `type`, or `null` when its feature is not in this build. */
export function getWorkspaceKind(type: TabType): WorkspaceKind | null {
   return WORKSPACE_KINDS[type] ?? null;
}

/** Whether this build can open a tab of `type`. */
export function hasWorkspaceKind(type: TabType): boolean {
   return getWorkspaceKind(type) !== null;
}

/** Who answers undo first. The character kind points at an instance under every other kind too, so it comes last. */
const UNDO_RANK: Record<TabType, number> = { pdf: 0, note: 1, board: 2, map: 3, character: 4 };
const KINDS_BY_UNDO_RANK = listWorkspaceKinds().sort((a, b) => UNDO_RANK[a.type] - UNDO_RANK[b.type]);

/** The undo history of the active document, read from the kinds' own pointers. `null` when none answers. */
export function activeUndoTarget(): UndoTarget | null {
   for (const kind of KINDS_BY_UNDO_RANK) {
      const target = kind.undoTarget();
      if (target) return target;
   }
   return null;
}
