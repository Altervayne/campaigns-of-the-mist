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

/** The descriptor for `type`, or `undefined` when this version does not know it. */
export function getWorkspaceKind(type: TabType): WorkspaceKind | undefined {
   return listWorkspaceKinds().find((kind) => kind.type === type);
}

/** The descriptor that handles a tab of `type`. A type this version does not know is handled as a character. */
export function resolveWorkspaceKind(type: TabType): WorkspaceKind {
   return getWorkspaceKind(type) ?? WORKSPACE_KINDS.character;
}
