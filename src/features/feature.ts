// -- Type Imports --
import type { ComponentType } from 'react';
import type { TabType } from '@/lib/workspaceKind/tabTypes';
import type { FullMap } from '@/lib/types/map';
import type { PdfDocument } from '@/lib/types/pdf';
import type { SweepResult } from '@/lib/assets/assetGarbageCollector';
import type { ApplyTags } from '@/lib/drawer/drawerImportActions';
import type { ExportedTagChannel } from '@/lib/utils/export-import';
import type { WorkspaceKind } from '@/lib/workspaceKind/workspaceKind';

/*
 * A feature is a part of the app a build can leave out. Its definition lists what it adds, and `@features`
 * resolves to the list of the build's mode: `full.ts`, `web.ts` or `core.ts`. Code every build has reads
 * `@features` and never imports a feature's own modules, or they come back into the builds without it.
 *
 * The tab store reads the list as it loads, so a definition reaches the tab store only behind an `import()`.
 */

/** The kinds of tab that belong to a feature. Every build has the others. */
export type FeatureTabType = Extract<TabType, 'pdf' | 'map'>;

/** What a feature does with files and with its drawer items. Read it from `FEATURE_DRAWER`: a part is absent without its feature. */
export interface FeatureDrawer {
   /** Reads a pdf into a new document and stores its bytes. Throws on a file it cannot read, before storing anything. */
   readonly importPdf?: (file: File) => Promise<PdfDocument>;
   /** Writes the drawer copy of a pdf over its working row, linked to `drawerItemId`. */
   readonly restorePdf?: (content: PdfDocument, drawerItemId: string) => Promise<void>;
   /** Downloads the annotations of a pdf. */
   readonly exportPdfMarkup?: (content: PdfDocument, fileName: string) => void;
   /** Stores the tree of a map file as a new map, filed in the folder. Returns its root id. */
   readonly importMap?: (tree: FullMap, parentFolderId: string | null, tags?: ExportedTagChannel, applyTags?: ApplyTags) => Promise<string>;
   /** Whether the map stored under the root id holds everything of the file's tree. */
   readonly hasWholeMap?: (rootMapId: string, tree: FullMap) => Promise<boolean>;
   /** Downloads a map with its images and tags. */
   readonly exportMap?: (rootMapId: string, drawerItemId: string) => Promise<void>;
   /** Deletes a map with everything on it, and its drawer item. Not undoable. */
   readonly deleteMap?: (rootMapId: string, drawerItemId: string) => Promise<void>;
}

/** What makes a sweep run: the app starting, the user asking, or the timer of a long session. */
export type SweepReason = 'startup' | 'manual' | 'periodic';

/** Deletes the stored files of one kind that nothing uses any more. */
export interface DataSweep {
   readonly run: (reason: SweepReason) => Promise<SweepResult>;
   /** Whether a periodic tick has a reason to run it. */
   readonly isWarranted: () => Promise<boolean>;
   /** Trims files that can be made again, once the unused ones are gone. */
   readonly evict?: Pick<DataSweep, 'run' | 'isWarranted'>;
}

export interface Feature {
   /** The descriptor of its tabs. */
   readonly kind: WorkspaceKind & { readonly type: FeatureTabType };
   /** Fetches the chunk of its tab surface. */
   readonly loadView: () => Promise<{ default: ComponentType }>;
   readonly drawer?: FeatureDrawer;
   /** The sweeps of the files it stores. Read them from `SWEEPS`. */
   readonly sweeps?: readonly DataSweep[];
}
