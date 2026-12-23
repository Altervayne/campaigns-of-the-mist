// -- Component Imports --
import { ContributionButton } from './ContributionButton';

// -- Store Imports --
import { useMapActions, useMapEditable } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { WorkspaceContribution } from '@/lib/workspaceKind/contributions';

/** The View/Edit toggle of the map tree. It reads the mode itself, so only a sidebar showing a map follows it. */
export function MapModeToggle({ contribution, isCollapsed }: { contribution: WorkspaceContribution; isCollapsed: boolean }) {
   const isEditable = useMapEditable();
   const { toggleMapMode } = useMapActions();

   return <ContributionButton contribution={contribution} isCollapsed={isCollapsed} onClick={toggleMapMode} isOn={isEditable} />;
}
