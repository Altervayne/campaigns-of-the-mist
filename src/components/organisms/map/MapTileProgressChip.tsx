// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

/*
 * The unobtrusive "sharpening" chip shown while an oversized map's full-res tiles stream in behind the
 * overview. Bottom-left, theme-tokened, out of the way of the fit control (bottom-right). Absent unless
 * tile generation is in progress.
 */

export function MapTileProgressChip() {
   const { t } = useTranslation();
   const tiling = useMapStore((state) => state.tiling);
   if (!tiling) return null;

   return (
      <div className={cn('absolute bottom-4 left-4 z-10 flex items-center gap-2 rounded-md px-3 py-1.5 text-xs text-muted-foreground', MAP_FROST)}>
         <MistSpinner variant="disc" size={14} />
         <span>{t('MapView.sharpening', { done: tiling.done, total: tiling.total })}</span>
      </div>
   );
}
