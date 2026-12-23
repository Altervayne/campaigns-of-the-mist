// -- Type Imports --
import type { ComponentType } from 'react';
import type { TabType } from '@/lib/workspaceKind/tabTypes';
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

export interface Feature {
   /** The descriptor of its tabs. */
   readonly kind: WorkspaceKind & { readonly type: FeatureTabType };
   /** Fetches the chunk of its tab surface. */
   readonly loadView: () => Promise<{ default: ComponentType }>;
}
