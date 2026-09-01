// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Link2, Link2Off } from 'lucide-react';

// -- Component Imports --
import { IconPicker } from '@/components/molecules/IconPicker';
import { LinkTargetList } from '@/components/molecules/links/LinkTargetList';
import { ColorPickerPopover } from '@/components/molecules/color/ColorPickerPopover';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Utils Imports --
import { resolvePortalIcon } from '@/lib/board/portalIcons';
import { readableTextColor } from '@/lib/color';
import { buildLinkHref } from '@/lib/portals/buildLinkToken';
import { readRecentColors, pushRecentColor } from '@/lib/recentColors';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapPoi } from '@/lib/types/map';

/*
 * The POI-only edit extras that ride the shared place window: appearance (marker colour + icon) and the
 * `cotm://` target (via the shared link picker). A region has none of these - its geometry is the shape,
 * edited by the region tool - so only the POI wrapper passes this. Discrete picks persist immediately.
 */

const POI_PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#0f172a'] as const;
const SECTION_LABEL = 'text-xs font-medium text-muted-foreground';

export function MapPoiEditExtras({ poi }: { poi: MapPoi }) {
   const { t } = useTranslation();
   const { updatePoi } = useMapActions();

   const [colorOpen, setColorOpen] = useState(false);
   const [iconOpen, setIconOpen] = useState(false);
   const [pendingColor, setPendingColor] = useState<string | undefined>(poi.color);
   const [targetOpen, setTargetOpen] = useState(false);

   const IconPreview = resolvePortalIcon(poi.icon || 'map-pin');
   const swatch = poi.color;

   // Persist on the picker's COMMIT (drag release / swatch / hex / remove), never per-mousemove or on close.
   const commitColor = (color: string | undefined) => {
      setPendingColor(color);
      void updatePoi(poi.id, { color });
      if (color && !(POI_PALETTE as readonly string[]).includes(color)) pushRecentColor(color);
   };

   return (
      <>
         {/* Appearance: colour + icon */}
         <div className="flex flex-col gap-1">
            <span className={SECTION_LABEL}>{t('MapView.poi.appearance')}</span>
            <div className="flex items-center gap-2">
               <ColorPickerPopover
                  open={colorOpen}
                  onOpenChange={(next) => { if (next) setPendingColor(poi.color); setColorOpen(next); }}
                  activeColor={swatch}
                  palette={POI_PALETTE}
                  recent={readRecentColors()}
                  recentLabel={t('BoardView.recentColors')}
                  removeLabel={t('MapView.poi.colorClear')}
                  onApply={(color) => setPendingColor(color)}
                  onCommit={commitColor}
                  trigger={
                     <button type="button" title={t('MapView.poi.colorLabel')} aria-label={t('MapView.poi.colorLabel')} className="h-8 w-8 shrink-0 rounded-md border border-border" style={{ backgroundColor: (colorOpen ? pendingColor : swatch) ?? 'rgb(var(--primary))' }} />
                  }
               />
               <Popover open={iconOpen} onOpenChange={setIconOpen}>
                  <PopoverTrigger asChild>
                     <button type="button" title={t('MapView.poi.iconLabel')} aria-label={t('MapView.poi.iconLabel')} className="flex h-8 items-center gap-1.5 rounded-md border border-border px-2 text-sm text-foreground hover:bg-accent">
                        {/* eslint-disable-next-line react-hooks/static-components */}
                        <IconPreview className="h-4 w-4" style={swatch ? { color: readableTextColor(swatch) } : undefined} />
                        <span className="text-xs text-muted-foreground">{t('MapView.poi.iconLabel')}</span>
                     </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64 p-0">
                     <IconPicker value={poi.icon ?? ''} onPick={(icon) => { void updatePoi(poi.id, { icon }); setIconOpen(false); }} />
                  </PopoverContent>
               </Popover>
            </div>
         </div>

         {/* Target */}
         <div className="flex flex-col gap-1">
            <span className={SECTION_LABEL}>{t('MapView.poi.targetLabel')}</span>
            <div className="flex items-center gap-2">
               <button type="button" onClick={() => setTargetOpen((v) => !v)} className="flex flex-1 items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-sm text-foreground hover:bg-accent">
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{poi.target ? t('MapView.poi.targetChange') : t('MapView.poi.targetSet')}</span>
               </button>
               {poi.target ? (
                  <button type="button" title={t('MapView.poi.targetClear')} aria-label={t('MapView.poi.targetClear')} onClick={() => void updatePoi(poi.id, { target: undefined })} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground">
                     <Link2Off className="h-4 w-4" />
                  </button>
               ) : null}
            </div>
            {targetOpen ? (
               <div className="mt-1 overflow-hidden rounded-md border border-border">
                  <LinkTargetList onPick={(target) => { void updatePoi(poi.id, { target: buildLinkHref(target) }); setTargetOpen(false); }} />
               </div>
            ) : null}
         </div>
      </>
   );
}
