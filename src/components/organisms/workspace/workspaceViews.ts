// -- React Imports --
import { lazy } from 'react';

// -- Local Imports --
import { FEATURES } from '@features';

// -- Type Imports --
import type { ComponentType } from 'react';
import type { Feature } from '@/features/feature';
import type { TabType } from '@/lib/character/tabManagerStore';

/*
 * The deferred surface of each kind of tab. Each pulls in a heavy stack that only the matching tab needs:
 * the note editor drags in the whole markdown/inspector chain with the CodeMirror vendor, the board its canvas
 * engine, the pdf reader the pdf.js stack and its worker. Splitting them off keeps the sheet's first paint
 * lean; the chunks are still precached, so all of them work offline. The character sheet is absent: it ships in
 * the main chunk and takes its props from the page. A kind whose feature is not in this build is absent too.
 */

interface WorkspaceView {
   /** Fetches the chunk. The prefetch and `View` share it, so a warmed view opens at once. */
   load: Feature['loadView'];
   View: ComponentType;
}

const deferred = (load: WorkspaceView['load']): WorkspaceView => ({ load, View: lazy(load) });

export const WORKSPACE_VIEWS: Partial<Record<Exclude<TabType, 'character'>, WorkspaceView>> = {
   note: deferred(() => import('@/components/organisms/note/NoteView').then((m) => ({ default: m.NoteView }))),
   board: deferred(() => import('@/components/organisms/board/BoardView').then((m) => ({ default: m.BoardView }))),
   ...Object.fromEntries(FEATURES.map(({ kind, loadView }) => [kind.type, deferred(loadView)])),
};
