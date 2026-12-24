// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { ColorPickerPopover } from '@/components/molecules/color/ColorPickerPopover';
import { RegionTexturePicker } from './RegionTexturePicker';

// -- Utils Imports --
import { readRecentColors, pushRecentColor } from '@/lib/recentColors';
import { MAP_COLOR_PALETTE } from './mapPalette';
import { MAP_ACCENT_HEX } from './mapChrome';
import {
   REGION_TEXTURE_SCALE_MAX,
   REGION_TEXTURE_SCALE_MIN,
   REGION_TEXTURE_SCALE_STEP,
   clampTextureScale,
   sliderPosToTextureScale,
   textureNeedsPattern,
   textureScaleToSliderPos,
} from '@/lib/maps/regionTexture';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { MapRegion, RegionTexture } from '@/lib/types/map';

/*
 * The region-only edit pieces of the shared place window, split across the form: the fill COLOUR swatch rides
 * the name row as a compact adornment, and the TEXTURE (a swatch grid, previewed in the colour) + a texture
 * SCALE slider (coarser/finer tiles, pattern textures only) sit after the description. All apply live - the
 * region re-skins on the map as they change. A region's geometry is the shape (edited by the region tool).
 */

const SECTION_LABEL = 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';

/** Compact fill-colour swatch for the name row (the same picker POIs use). */
export function MapRegionAppearance({ region }: { region: MapRegion }) {
   const { t } = useTranslation();
   const { updateRegionDetail } = useMapActions();

   const [colorOpen, setColorOpen] = useState(false);
   const [pendingColor, setPendingColor] = useState<string | undefined>(region.color);

   // Persist on the picker's COMMIT (drag release / swatch / hex / remove), never per-mousemove or on close.
   const commitColor = (color: string | undefined) => {
      setPendingColor(color);
      void updateRegionDetail(region.id, { color });
      if (color && !(MAP_COLOR_PALETTE as readonly string[]).includes(color)) pushRecentColor(color);
   };

   return (
      <ColorPickerPopover
         open={colorOpen}
         onOpenChange={(next) => { if (next) setPendingColor(region.color); setColorOpen(next); }}
         activeColor={region.color}
         palette={MAP_COLOR_PALETTE}
         recent={readRecentColors()}
         recentLabel={t('BoardView.recentColors')}
         onApply={(color) => setPendingColor(color)}
         onCommit={commitColor}
         trigger={
            <button type="button" title={t('MapView.region.colorLabel')} aria-label={t('MapView.region.colorLabel')} className="h-8 w-8 shrink-0 rounded-sm border border-border" style={{ backgroundColor: (colorOpen ? pendingColor : region.color) || MAP_ACCENT_HEX }} />
         }
      />
   );
}

/** Texture picker + scale slider, a full section after the description. */
export function MapRegionTextureExtras({ region }: { region: MapRegion }) {
   const { t } = useTranslation();
   const { updateRegionDetail, previewRegionTextureScale } = useMapActions();

   const texture: RegionTexture = region.texture ?? 'none';
   const scale = clampTextureScale(region.textureScale);
   const scalable = textureNeedsPattern(texture);

   return (
      <div className="flex flex-col gap-3">
         {/* Texture */}
         <div className="flex flex-col gap-1">
            <span className={SECTION_LABEL}>{t('MapView.region.textureLabel')}</span>
            <RegionTexturePicker value={texture} color={region.color} scale={scale} onPick={(next) => void updateRegionDetail(region.id, { texture: next })} />
         </div>

         {/* Texture scale (pattern textures only) */}
         {scalable ? (
            <TextureScaleSlider
               scale={scale}
               onInput={(next) => previewRegionTextureScale(region.id, next)}
               onCommit={(next) => void updateRegionDetail(region.id, { textureScale: Math.round(next * 100) / 100 })}
            />
         ) : null}
      </div>
   );
}

/*
 * The texture-scale control: a full-width range slider with a live numeric readout that is itself editable.
 * Dragging previews on the map through `onInput` (in-memory only); the release - or an entry in the number
 * field - commits once through `onCommit`, so a drag never floods IndexedDB.
 */
function TextureScaleSlider({ scale, onInput, onCommit }: { scale: number; onInput: (v: number) => void; onCommit: (v: number) => void }) {
   const { t } = useTranslation();
   const [draft, setDraft] = useState<string | null>(null);

   const commitText = () => {
      if (draft === null) return;
      const trimmed = draft.trim();
      setDraft(null);
      if (trimmed === '') return; // empty entry reverts to the current value
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) onCommit(clampTextureScale(Math.round(parsed * 100) / 100));
   };

   return (
      <div className="flex flex-col gap-1.5">
         <div className="flex items-center justify-between">
            <span className={SECTION_LABEL}>{t('MapView.region.textureScaleLabel')}</span>
            <div className="flex items-center gap-1">
               <input
                  type="number"
                  min={REGION_TEXTURE_SCALE_MIN}
                  max={REGION_TEXTURE_SCALE_MAX}
                  step={REGION_TEXTURE_SCALE_STEP}
                  value={draft ?? String(Math.round(scale * 100) / 100)}
                  onChange={(event) => {
                     setDraft(event.target.value);
                     const parsed = Number(event.target.value);
                     if (Number.isFinite(parsed) && parsed >= REGION_TEXTURE_SCALE_MIN && parsed <= REGION_TEXTURE_SCALE_MAX) onInput(parsed);
                  }}
                  onBlur={commitText}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                  aria-label={t('MapView.region.textureScaleLabel')}
                  className="w-14 rounded-sm border border-border bg-transparent px-1.5 py-0.5 text-right text-sm tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
               />
               <span className="text-sm text-muted-foreground">×</span>
            </div>
         </div>
         {/* The slider runs on a normalized [0,1] LOG position so scale grows geometrically across its travel. */}
         <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={textureScaleToSliderPos(scale)}
            onChange={(event) => onInput(sliderPosToTextureScale(Number(event.target.value)))}
            onPointerUp={() => onCommit(scale)}
            onKeyUp={(event) => { if (event.key.startsWith('Arrow')) onCommit(scale); }}
            aria-label={t('MapView.region.textureScaleLabel')}
            className="w-full cursor-pointer accent-primary"
         />
      </div>
   );
}
