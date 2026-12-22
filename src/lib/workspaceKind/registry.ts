// -- Local Imports --
import { boardKind } from './boardKind';
import { noteKind } from './noteKind';

// -- Type Imports --
import type { TabType } from '@/lib/character/tabManagerStore';
import type { WorkspaceKind } from './workspaceKind';

/** Every kind that has a descriptor, by tab type. */
export const WORKSPACE_KINDS = {
   board: boardKind,
   note: noteKind,
} satisfies Partial<Record<TabType, WorkspaceKind>>;

/** The registered descriptors, in registry order. */
export function listWorkspaceKinds(): WorkspaceKind[] {
   return Object.values(WORKSPACE_KINDS);
}

/** The descriptor for `type`, or `undefined` when it has none. */
export function getWorkspaceKind(type: TabType): WorkspaceKind | undefined {
   return listWorkspaceKinds().find((kind) => kind.type === type);
}
