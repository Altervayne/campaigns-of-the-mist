// -- Local Imports --
import { mapKind } from '@/lib/workspaceKind/mapKind';

// -- Type Imports --
import type { Feature } from './feature';

/** Maps: their tabs and everything that draws or edits one. */
export const mapsFeature: Feature = {
   kind: mapKind,
   loadView: () => import('@/components/organisms/map/MapWorkspace').then((m) => ({ default: m.MapWorkspace })),
};
