// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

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
      <div className="absolute bottom-4 left-4 z-10 flex items-center gap-2 rounded-lg border border-border bg-card/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur-sm">
         <MistSpinner variant="disc" size={14} />
         <span>{t('MapView.sharpening', { done: tiling.done, total: tiling.total })}</span>
      </div>
   );
}
