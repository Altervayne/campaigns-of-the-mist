// -- Local Imports --
import { boardKind } from './boardKind';
import { characterKind } from './characterKind';
import { mapKind } from './mapKind';
import { noteKind } from './noteKind';
import { pdfKind } from './pdfKind';

// -- Type Imports --
import type { TabType } from '@/lib/character/tabManagerStore';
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
