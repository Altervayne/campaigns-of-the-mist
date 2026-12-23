// -- Store and Hook Imports --
import { usePdfFileIO } from './usePdfFileIO';

// -- Type Imports --
import type { FeatureSidebar, FeatureUi } from '@/features/ui/featureUi';
import type { pdfKind } from '@/lib/workspaceKind/pdfKind';
import type { BindingsOf } from './useSidebarBindings';

/** What the sidebar's commands run for a pdf. */
export function usePdfSidebar({ saves }: Parameters<FeatureUi['useSidebar']>[0]): FeatureSidebar {
   const { exportFile, exportAnnotations, applyAnnotations } = usePdfFileIO();
   const bindings: BindingsOf<typeof pdfKind> = {
      save: { run: saves.savePdfToDrawer },
      exportFile: { run: exportFile },
      exportAnnotations: { run: exportAnnotations },
      applyAnnotations: { run: applyAnnotations },
   };
   return { bindings };
}
