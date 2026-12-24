// -- React Imports --
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Circle, DraftingCompass, Hexagon, Lasso, MapPin, Minus, Plus, Ruler, Spline, Square, Stamp } from 'lucide-react';

// -- Shape Imports --
import { MAX_REGULAR_SIDES, MIN_REGULAR_SIDES } from '@/lib/maps/regionAuthoring';

// -- Component Imports --
import { MapColorSwatch } from './MapColorSwatch';

// -- Basic UI Imports --
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

/*
 * The active PLACEMENT tool's arming controls, rendered inline inside the main toolbar (between the tool
 * cluster and the view cluster). It emits a leading divider, the tool's one-line hint as a subordinate muted
 * note, then the tool's subtype/shape sub-toggle (Pin's POI|Quick, Region's shapes, Measure's ruler|compass),
 * the regular-polygon side stepper, and the arming colour swatch (the colour a new placement adopts). Returns
 * null in the locked View mode and in the Select tool, so the divider and controls fold away with it. Selection
 * editing (recolour, path style, delete) lives on the floating {@link MapSelectionToolbar}, not here.
 */

export function MapToolContextSection() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const regionKind = useMapStore((state) => state.regionKind);
   const regularSides = useMapStore((state) => state.regularSides);
   const measureKind = useMapStore((state) => state.measureKind);
   const editable = useMapEditable();
   const { setTool, setRegionKind, setRegularSides, setMeasureKind } = useMapActions();

   // The locked View mode shows nothing authoring: no swatch or sub-toggles.
   if (!editable) return null;

   // The arming swatch shows for a colour-bearing placement tool (the colour a new placement adopts).
   const showSwatch = tool === 'poi' || tool === 'region' || tool === 'path' || tool === 'measure';

   const hint =
      tool === 'poi' ? t('MapView.tool.poiHint')
      : tool === 'quick' ? t('MapView.tool.quickHint')
      : tool === 'region' ? (regionKind === 'polygon' ? t('MapView.tool.freeformHint') : regionKind === 'path' ? t('MapView.tool.curveHint') : t('MapView.tool.regionHint'))
      : tool === 'calibrate' ? t('MapView.scale.pickHint')
      : tool === 'path' ? t('MapView.path.hint')
      : tool === 'measure' ? (measureKind === 'compass' ? t('MapView.measure.compassHint') : t('MapView.measure.rulerHint'))
      : null;

   // Real controls only; the hint sits ahead of these as a subordinate note, not a peer section.
   const controls: ReactNode[] = [];
   if (tool === 'poi' || tool === 'quick') {
      controls.push(
         <>
            <SubToggle active={tool === 'poi'} title={t('MapView.tool.poi')} label={t('MapView.tool.poi')} shortcut="P" onClick={() => setTool('poi')}>
               <MapPin className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={tool === 'quick'} title={t('MapView.tool.quick')} label={t('MapView.tool.quick')} shortcut="Q" onClick={() => setTool('quick')}>
               <Stamp className="h-3.5 w-3.5" />
            </SubToggle>
         </>,
      );
   }
   if (tool === 'region') {
      controls.push(
         <>
            <SubToggle active={regionKind === 'rect'} title={t('MapView.tool.shapeRect')} label={t('MapView.tool.shapeRect')} onClick={() => setRegionKind('rect')}>
               <Square className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={regionKind === 'ellipse'} title={t('MapView.tool.shapeEllipse')} label={t('MapView.tool.shapeEllipse')} onClick={() => setRegionKind('ellipse')}>
               <Circle className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={regionKind === 'regularPolygon'} title={t('MapView.tool.shapePolygon')} label={t('MapView.tool.shapePolygon')} onClick={() => setRegionKind('regularPolygon')}>
               <Hexagon className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={regionKind === 'polygon'} title={t('MapView.tool.shapeFreeform')} label={t('MapView.tool.shapeFreeform')} onClick={() => setRegionKind('polygon')}>
               <Lasso className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={regionKind === 'path'} title={t('MapView.tool.shapeCurve')} label={t('MapView.tool.shapeCurve')} onClick={() => setRegionKind('path')}>
               <Spline className="h-3.5 w-3.5" />
            </SubToggle>
            {regionKind === 'regularPolygon' ? <SidesStepper sides={regularSides} onChange={setRegularSides} label={t('MapView.tool.sidesLabel')} /> : null}
         </>,
      );
   }
   if (tool === 'measure') {
      controls.push(
         <>
            <SubToggle active={measureKind === 'ruler'} title={t('MapView.measure.ruler')} label={t('MapView.measure.ruler')} onClick={() => setMeasureKind('ruler')}>
               <Ruler className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={measureKind === 'compass'} title={t('MapView.measure.compass')} label={t('MapView.measure.compass')} onClick={() => setMeasureKind('compass')}>
               <DraftingCompass className="h-3.5 w-3.5" />
            </SubToggle>
         </>,
      );
   }
   if (showSwatch) controls.push(<MapColorSwatch />);

   // Nothing to arm (Select, or a tool with neither hint nor controls): fold the whole section, divider and all.
   if (!hint && controls.length === 0) return null;

   return (
      <>
         <span className="mx-1 h-5 w-px shrink-0 bg-border" aria-hidden />
         {hint ? <span className="mr-1.5 shrink-0 text-xs text-muted-foreground">{hint}</span> : null}
         {controls.map((control, index) => (
            <Fragment key={index}>
               {index > 0 ? <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden /> : null}
               {control}
            </Fragment>
         ))}
      </>
   );
}

/** A compact styled stepper for a regular polygon's side count: −/+ buttons around a readout, clamped to range. */
function SidesStepper({ sides, onChange, label }: { sides: number; onChange: (sides: number) => void; label: string }) {
   const stepClass =
      'flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-muted-foreground';
   return (
      <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label={label}>
         <Tooltip>
            <TooltipTrigger asChild>
               <button type="button" onClick={() => onChange(sides - 1)} disabled={sides <= MIN_REGULAR_SIDES} aria-label={`${label} −`} className={stepClass}>
                  <Minus className="h-3.5 w-3.5" />
               </button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
         </Tooltip>
         <span className="min-w-4 text-center text-xs tabular-nums text-foreground" aria-live="polite">{sides}</span>
         <Tooltip>
            <TooltipTrigger asChild>
               <button type="button" onClick={() => onChange(sides + 1)} disabled={sides >= MAX_REGULAR_SIDES} aria-label={`${label} +`} className={stepClass}>
                  <Plus className="h-3.5 w-3.5" />
               </button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
         </Tooltip>
      </div>
   );
}

/** A compact labeled toggle for a tool's sub-option (subtype / shape); an optional `shortcut` trails the
    tooltip as a muted keycap (kept out of the a11y label). */
function SubToggle({ active, title, label, shortcut, onClick, children }: { active: boolean; title: string; label: string; shortcut?: string; onClick: () => void; children: ReactNode }) {
   return (
      <Tooltip>
         <TooltipTrigger asChild>
            <button
               type="button"
               onClick={onClick}
               aria-label={title}
               aria-pressed={active}
               className={cn(
                  'flex h-7 shrink-0 items-center gap-1 rounded-sm px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
               )}
            >
               {children}
               <span>{label}</span>
            </button>
         </TooltipTrigger>
         <TooltipContent>
            {title}
            {shortcut ? <span className="ml-1.5 text-primary-foreground/60">{shortcut}</span> : null}
         </TooltipContent>
      </Tooltip>
   );
}
