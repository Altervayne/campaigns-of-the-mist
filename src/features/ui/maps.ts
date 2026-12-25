// -- Icon Imports --
import { Map as MapIcon } from 'lucide-react';

// -- Component Imports --
import { MapLinkStep } from '@/components/molecules/links/MapLinkStep';
import { MapUndoRedoControls } from '@/components/molecules/MapUndoRedoControls';
import { MapWorkspaceCard } from '@/components/molecules/workspace-picker/MapWorkspaceCard';
import { MapPreview } from '@/components/organisms/drawer/MapPreview';
import { MapTab } from '@/components/organisms/tabs/MapTab';
import { MapTabPreview } from '@/components/organisms/tabs/MapTabPreview';

// -- Store and Hook Imports --
import { useMapCommands } from '@/hooks/command-palette/useMapCommands';
import { useMapSidebar } from '@/hooks/sidebar/useMapSidebar';
import { useActiveMapDocument } from '@/lib/maps/useActiveMapDocument';
import { useMapStore } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { listRootMaps } from '@/lib/maps/mapRepository';
import { DESKTOP_MAPS_TUTORIAL } from '@/lib/tutorial/definitions/desktop.maps';
import { seedDemoMap, teardownDemoMap } from '@/lib/tutorial/demo/demoMapContent';
import { runMapTutorialAction } from '@/lib/tutorial/runMapTutorialAction';

// -- Type Imports --
import type { FeatureUi } from './featureUi';

export const mapsUi: FeatureUi = {
   type: 'map',
   Tab: MapTab,
   TabPreview: MapTabPreview,
   dragIdentity: ({ id, title }) => {
      // The store holds only the active map.
      const { activeMapId, map } = useMapStore.getState();
      return { icon: MapIcon, name: (activeMapId === id ? map?.name : undefined) ?? title };
   },
   UndoRedoControls: MapUndoRedoControls,
   WorkspaceCard: MapWorkspaceCard,
   drawerPreview: { itemType: 'MAP', Preview: MapPreview },
   linkPicker: { group: { heading: 'NoteView.linkPicker.groups.maps', Icon: MapIcon, load: listRootMaps }, Step: MapLinkStep },
   useActiveDocument: useActiveMapDocument,
   useCommands: useMapCommands,
   useSidebar: useMapSidebar,
   tutorial: {
      definitions: [DESKTOP_MAPS_TUTORIAL],
      runAction: runMapTutorialAction,
      subscribe: useMapStore.subscribe,
      demo: { kind: 'map', seed: seedDemoMap, teardown: teardownDemoMap },
   },
};
