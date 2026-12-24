// -- Component Imports --
import { MapModeToggle } from '@/components/organisms/sidebar/MapModeToggle';

// -- Utils Imports --
import { mapKind } from '@/lib/workspaceKind/mapKind';

// -- Store and Hook Imports --
import { useSaveMapToDrawer } from '@/hooks/useSaveMapToDrawer';
import { useMapFileIO } from './useMapFileIO';

// -- Type Imports --
import type { FeatureSidebar, FeatureUi } from '@/features/ui/featureUi';
import type { BindingsOf } from './useSidebarBindings';

/** What the sidebar's commands run for a map. */
export function useMapSidebar({ pickFile }: Parameters<FeatureUi['useSidebar']>[0]): FeatureSidebar {
   const { openers, exportFile, importFile, updateFromFile, updateDialog } = useMapFileIO();
   const { saveMapToDrawer, saveMapAsToDrawer } = useSaveMapToDrawer();
   const bindings: BindingsOf<typeof mapKind> = {
      toggleEdit: { Control: MapModeToggle },
      save: { run: saveMapToDrawer },
      saveAs: { run: saveMapAsToDrawer },
      exportFile: { run: exportFile },
      importFile: { run: () => pickFile(mapKind.importAccepts, importFile) },
      updateFromFile: { run: () => pickFile(mapKind.importAccepts, updateFromFile) },
   };
   return { bindings, openers, dialog: updateDialog };
}
