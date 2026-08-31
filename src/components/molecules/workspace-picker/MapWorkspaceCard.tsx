// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { WorkspaceCard } from './WorkspaceCard';
import { MapVignette } from './MapVignette';

// -- Store Imports --
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Constants --
import { MAP_VISUAL } from '@/lib/constants/gameVisuals';

/*
 * The Map workspace card: creates a fresh map and opens its tab. An empty map opens straight into its
 * import drop-zone, so the flow is create -> drop/pick an image -> pan/zoom. Mirrors the board/note
 * cards; the map row materializes asynchronously, so the picker can dismiss at once.
 */

interface MapWorkspaceCardProps {
   /** Fired once the map tab is opening (dismisses the picker). */
   onChoose?: () => void;
}

export function MapWorkspaceCard({ onChoose }: MapWorkspaceCardProps) {
   const { t } = useTranslation();
   const { createMapTab } = useTabManagerActions();

   const MapIcon = MAP_VISUAL.Icon;

   const create = () => {
      void createMapTab();
      onChoose?.();
   };

   return (
      <WorkspaceCard
         accentRgb={MAP_VISUAL.accentRgb}
         icon={<MapIcon className="h-6 w-6" />}
         title={t('Tabs.newTabDialog.newMapTitle')}
         subtitle={t('Tabs.newTabDialog.newMapSubtitle')}
         onClick={create}
         vignette={<MapVignette />}
      />
   );
}
