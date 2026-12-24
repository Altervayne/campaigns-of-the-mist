// -- Store and Hook Imports --
import { useSavePdfToDrawer } from '@/hooks/useSavePdfToDrawer';
import { usePdfFileIO } from './usePdfFileIO';

// -- Type Imports --
import type { FeatureSidebar } from '@/features/ui/featureUi';
import type { pdfKind } from '@/lib/workspaceKind/pdfKind';
import type { BindingsOf } from './useSidebarBindings';

/** What the sidebar's commands run for a pdf. */
export function usePdfSidebar(): FeatureSidebar {
   const { exportFile, exportAnnotations, applyAnnotations } = usePdfFileIO();
   const { savePdfToDrawer } = useSavePdfToDrawer();
   const bindings: BindingsOf<typeof pdfKind> = {
      save: { run: savePdfToDrawer },
      exportFile: { run: exportFile },
      exportAnnotations: { run: exportAnnotations },
      applyAnnotations: { run: applyAnnotations },
   };
   return { bindings };
}
