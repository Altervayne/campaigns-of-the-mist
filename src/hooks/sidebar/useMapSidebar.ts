// -- Component Imports --
import { MapModeToggle } from '@/components/organisms/sidebar/MapModeToggle';

// -- Utils Imports --
import { mapKind } from '@/lib/workspaceKind/mapKind';

// -- Store and Hook Imports --
import { useMapFileIO } from './useMapFileIO';

// -- Type Imports --
import type { FeatureSidebar, FeatureUi } from '@/features/ui/featureUi';
import type { BindingsOf } from './useSidebarBindings';

/** What the sidebar's commands run for a map. */
export function useMapSidebar({ saves, pickFile }: Parameters<FeatureUi['useSidebar']>[0]): FeatureSidebar {
   const { openers, exportFile, importFile, updateFromFile, updateDialog } = useMapFileIO();
   const bindings: BindingsOf<typeof mapKind> = {
      toggleEdit: { Control: MapModeToggle },
      save: { run: saves.saveMapToDrawer },
      saveAs: { run: saves.saveMapAsToDrawer },
      exportFile: { run: exportFile },
      importFile: { run: () => pickFile(mapKind.importAccepts, importFile) },
      updateFromFile: { run: () => pickFile(mapKind.importAccepts, updateFromFile) },
   };
   return { bindings, openers, dialog: updateDialog };
}
