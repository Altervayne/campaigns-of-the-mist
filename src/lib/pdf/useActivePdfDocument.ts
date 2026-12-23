// -- Store and Hook Imports --
import { useInstanceDrawerId } from '@/hooks/useActiveWorkspaceDrawerItemId';
import { useActivePdfInstance } from './ActivePdfStoreContext';

// -- Type Imports --
import type { ActiveDocument } from '@/features/ui/featureUi';

/** The pdf of the active tab, or `null` off a pdf. */
export function useActivePdfDocument(): ActiveDocument | null {
   const store = useActivePdfInstance();
   const drawerItemId = useInstanceDrawerId(store);
   return store && { drawerItemId };
}
