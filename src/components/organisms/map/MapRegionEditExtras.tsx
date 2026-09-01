// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Minus, Plus } from 'lucide-react';

// -- Component Imports --
import { ColorPickerPopover } from '@/components/molecules/color/ColorPickerPopover';
import { RegionTexturePicker } from './RegionTexturePicker';

// -- Utils Imports --
import { readRecentColors, pushRecentColor } from '@/lib/recentColors';
import {
   REGION_TEXTURE_SCALE_MAX,
   REGION_TEXTURE_SCALE_MIN,
   REGION_TEXTURE_SCALE_STEP,
   clampTextureScale,
   textureNeedsPattern,
} from '@/lib/maps/regionTexture';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapRegion, RegionTexture } from '@/lib/types/map';

/*
 * The region-only edit extras that ride the shared place window: fill COLOUR (the same picker POIs use),
 * TEXTURE (a swatch grid, previewed in the colour), and a texture SCALE stepper (coarser/finer tiles, shown
 * only for pattern textures). All apply live - the region re-skins on the map as they change. A region's
 * geometry is the shape (edited by the region tool), so no appearance beyond fill here.
 */

const REGION_PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#0f172a'] as const;
const SECTION_LABEL = 'text-xs font-medium text-muted-foreground';

export function MapRegionEditExtras({ region }: { region: MapRegion }) {
   const { t } = useTranslation();
   const { updateRegionDetail } = useMapActions();

   const [colorOpen, setColorOpen] = useState(false);
   const [pendingColor, setPendingColor] = useState<string | undefined>(region.color);
   const texture: RegionTexture = region.texture ?? 'none';
   const scale = clampTextureScale(region.textureScale);
   const scalable = textureNeedsPattern(texture);

   // Persist on the picker's COMMIT (drag release / swatch / hex / remove), never per-mousemove or on close.
   const commitColor = (color: string | undefined) => {
      setPendingColor(color);
      void updateRegionDetail(region.id, { color });
      if (color && !(REGION_PALETTE as readonly string[]).includes(color)) pushRecentColor(color);
   };

   const stepScale = (delta: number) => {
      const next = clampTextureScale(Math.round((scale + delta) * 100) / 100);
      if (next !== scale) void updateRegionDetail(region.id, { textureScale: next });
   };

   return (
      <div className="flex flex-col gap-3">
         {/* Fill colour */}
         <div className="flex flex-col gap-1">
            <span className={SECTION_LABEL}>{t('MapView.region.colorLabel')}</span>
            <ColorPickerPopover
               open={colorOpen}
               onOpenChange={(next) => { if (next) setPendingColor(region.color); setColorOpen(next); }}
               activeColor={region.color}
               palette={REGION_PALETTE}
               recent={readRecentColors()}
               recentLabel={t('BoardView.recentColors')}
               removeLabel={t('MapView.region.colorClear')}
               onApply={(color) => setPendingColor(color)}
               onCommit={commitColor}
               trigger={
                  <button type="button" title={t('MapView.region.colorLabel')} aria-label={t('MapView.region.colorLabel')} className="h-8 w-8 shrink-0 rounded-md border border-border" style={{ backgroundColor: (colorOpen ? pendingColor : region.color) ?? 'rgb(var(--ring))' }} />
               }
            />
         </div>

         {/* Texture */}
         <div className="flex flex-col gap-1">
            <span className={SECTION_LABEL}>{t('MapView.region.textureLabel')}</span>
            <RegionTexturePicker value={texture} color={region.color} scale={scale} onPick={(next) => void updateRegionDetail(region.id, { texture: next })} />
         </div>

         {/* Texture scale (pattern textures only) */}
         {scalable ? (
            <div className="flex items-center justify-between gap-2">
               <span className={SECTION_LABEL}>{t('MapView.region.textureScaleLabel')}</span>
               <div className="flex items-center gap-1">
                  <button
                     type="button"
                     onClick={() => stepScale(-REGION_TEXTURE_SCALE_STEP)}
                     disabled={scale <= REGION_TEXTURE_SCALE_MIN}
                     title={t('MapView.region.textureScaleFiner')}
                     aria-label={t('MapView.region.textureScaleFiner')}
                     className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
                  >
                     <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-10 text-center text-sm tabular-nums text-foreground">{scale.toFixed(2)}×</span>
                  <button
                     type="button"
                     onClick={() => stepScale(REGION_TEXTURE_SCALE_STEP)}
                     disabled={scale >= REGION_TEXTURE_SCALE_MAX}
                     title={t('MapView.region.textureScaleCoarser')}
                     aria-label={t('MapView.region.textureScaleCoarser')}
                     className="flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
                  >
                     <Plus className="h-4 w-4" />
                  </button>
               </div>
            </div>
         ) : null}
      </div>
   );
}
