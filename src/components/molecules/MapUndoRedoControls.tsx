// -- Component Imports --
import { UndoRedoButtons } from './UndoRedoButtons';

// -- Store and Hook Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/**
 * The sidebar undo/redo control for a map tab, fed from the singleton map store's per-node command engine.
 * (The board's equivalent is {@link import('./BoardUndoRedoControls').BoardUndoRedoControls}.)
 *
 * Map history is per node: the store re-points the active engine on descent/ascent, mirroring its
 * availability into reactive `canUndo`/`canRedo`. The undo/redo actions resync the surface after reverting.
 */
export function MapUndoRedoControls({ isCollapsed }: { isCollapsed: boolean }) {
   const canUndo = useMapStore((state) => state.canUndo);
   const canRedo = useMapStore((state) => state.canRedo);
   const { undo, redo } = useMapActions();

   return (
      <UndoRedoButtons
         controller={{ undo: () => void undo(), redo: () => void redo(), canUndo, canRedo }}
         isCollapsed={isCollapsed}
      />
   );
}
