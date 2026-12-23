// -- Local Imports --
import { boardKind } from './boardKind';
import { characterKind } from './characterKind';
import { mapKind } from './mapKind';
import { noteKind } from './noteKind';
import { pdfKind } from './pdfKind';

// -- Type Imports --
import type { TabType } from '@/lib/character/tabManagerStore';
import type { UndoTarget } from '@/lib/elementWindow/elementWindowUndo';
import type { WorkspaceKind } from './workspaceKind';

/** The descriptor of every tab type. */
export const WORKSPACE_KINDS = {
   character: characterKind,
   board: boardKind,
   note: noteKind,
   pdf: pdfKind,
   map: mapKind,
} satisfies Record<TabType, WorkspaceKind>;

/** The registered descriptors, in registry order. */
export function listWorkspaceKinds(): WorkspaceKind[] {
   return Object.values(WORKSPACE_KINDS);
}

/** The descriptor for `type`. */
export function getWorkspaceKind(type: TabType): WorkspaceKind {
   return WORKSPACE_KINDS[type];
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
