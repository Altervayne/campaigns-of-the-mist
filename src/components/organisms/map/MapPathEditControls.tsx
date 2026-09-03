// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Ruler, SlidersHorizontal } from 'lucide-react';

// -- Component Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Path Model Imports --
import { hasManualHandles, MAX_PATH_WIDTH, MIN_PATH_WIDTH, PATH_WIDTH_STEP } from '@/lib/maps/mapPath';

// -- Store Imports --
import { useMapActions } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MapPath, MapPathLineStyle } from '@/lib/types/map';

/*
 * The selected-path editors for the sub-strip: an inline line-style toggle (solid / dashed / dotted) beside a
 * popover holding the thickness + smoothness sliders (the sub-strip stays compact; the sliders get room to
 * read). Style toggles persist at once; the sliders preview in-memory as they drag and persist on release, so a
 * drag never floods IndexedDB. Colour + delete live on the main bar. Theme-tokened chrome only.
 */

const LINE_STYLES: readonly MapPathLineStyle[] = ['solid', 'dashed', 'dotted'];

/** The compact-toggle chrome shared by the line-style buttons (mirrors the sub-strip's SubToggle). */
const TOGGLE_CLASS =
   'flex h-7 shrink-0 items-center justify-center rounded-md px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function MapPathEditControls({ path }: { path: MapPath }) {
   const { t } = useTranslation();
   const { updatePath, previewPath, commitPaths, clearPathHandles } = useMapActions();
   const manualTuned = hasManualHandles(path);
   const showLength = path.showLength !== false; // absent defaults to shown

   const styleLabel: Record<MapPathLineStyle, string> = {
      solid: t('MapView.path.solid'),
      dashed: t('MapView.path.dashed'),
      dotted: t('MapView.path.dotted'),
   };

   return (
      <>
         {/* Length chip toggle: the derived distance chip shows on select/hover only when on. */}
         <button
            type="button"
            onClick={() => void updatePath(path.id, { showLength: !showLength })}
            title={t('MapView.path.showLength')}
            aria-label={t('MapView.path.showLength')}
            aria-pressed={showLength}
            className={cn(TOGGLE_CLASS, showLength ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground')}
         >
            <Ruler className="h-3.5 w-3.5" />
         </button>

         {LINE_STYLES.map((style) => (
            <button
               key={style}
               type="button"
               onClick={() => void updatePath(path.id, { lineStyle: style })}
               title={styleLabel[style]}
               aria-label={styleLabel[style]}
               aria-pressed={path.lineStyle === style}
               className={cn(TOGGLE_CLASS, path.lineStyle === style ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground')}
            >
               <LineStyleGlyph style={style} />
            </button>
         ))}

         <Popover>
            <PopoverTrigger asChild>
               <button
                  type="button"
                  title={t('MapView.path.styleLabel')}
                  aria-label={t('MapView.path.styleLabel')}
                  className={cn(TOGGLE_CLASS, 'gap-1 text-xs text-muted-foreground hover:text-foreground')}
               >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
               </button>
            </PopoverTrigger>
            <PopoverContent align="center" side="top" className="w-56 border-border bg-card/95 backdrop-blur">
               <div className="flex flex-col gap-3">
                  <SliderRow
                     label={t('MapView.path.thickness')}
                     readout={`${Math.round(path.width)} px`}
                     min={MIN_PATH_WIDTH}
                     max={MAX_PATH_WIDTH}
                     step={PATH_WIDTH_STEP}
                     value={path.width}
                     onInput={(value) => previewPath(path.id, { width: value })}
                     onCommit={commitPaths}
                  />
                  <SliderRow
                     label={t('MapView.path.smoothness')}
                     readout={`${Math.round(path.smoothness * 100)}%`}
                     min={0}
                     max={1}
                     step={0.01}
                     value={path.smoothness}
                     onInput={(value) => previewPath(path.id, { smoothness: value })}
                     onCommit={commitPaths}
                  />
                  {/* Resets every hand-tuned tangent on the route back to pure smoothness; hidden when none is set. */}
                  {manualTuned ? (
                     <button
                        type="button"
                        onClick={() => void clearPathHandles(path.id)}
                        className="rounded-md border border-border px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                     >
                        {t('MapView.path.resetCurves')}
                     </button>
                  ) : null}
               </div>
            </PopoverContent>
         </Popover>
      </>
   );
}

/*
 * A labelled range row: the value previews live through `onInput` as it drags (in-memory) and persists once on
 * release / arrow-key through `onCommit`. The native range is styled (accent + no track chrome beyond it).
 */
function SliderRow({ label, readout, min, max, step, value, onInput, onCommit }: {
   label: string;
   readout: string;
   min: number;
   max: number;
   step: number;
   value: number;
   onInput: (value: number) => void;
   onCommit: () => void;
}) {
   return (
      <div className="flex flex-col gap-1.5">
         <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">{label}</span>
            <span className="text-xs tabular-nums text-foreground">{readout}</span>
         </div>
         <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(event) => onInput(Number(event.target.value))}
            onPointerUp={onCommit}
            onKeyUp={(event) => { if (event.key.startsWith('Arrow')) onCommit(); }}
            aria-label={label}
            className="w-full cursor-pointer accent-primary"
         />
      </div>
   );
}

/** A tiny line preview matching a line style, used as the toggle's glyph. */
function LineStyleGlyph({ style }: { style: MapPathLineStyle }) {
   const dash = style === 'dashed' ? '5 3' : style === 'dotted' ? '0 4' : undefined;
   return (
      <svg width={20} height={10} viewBox="0 0 20 10" aria-hidden className="text-current">
         <line x1={1} y1={5} x2={19} y2={5} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeDasharray={dash} />
      </svg>
   );
}
