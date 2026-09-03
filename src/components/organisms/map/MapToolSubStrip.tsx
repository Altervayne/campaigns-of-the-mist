// -- React Imports --
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Circle, DraftingCompass, Hexagon, Lasso, MapPin, Minus, Plus, Ruler, Spline, Square, Stamp, Trash2 } from 'lucide-react';

// -- Shape Imports --
import { MAX_REGULAR_SIDES, MIN_REGULAR_SIDES } from '@/lib/maps/regionAuthoring';

// -- Component Imports --
import { MapPathEditControls } from './MapPathEditControls';
import { MapColorSwatch } from './MapColorSwatch';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions, useMapEditable } from '@/lib/stores/mapStore';

/*
 * The contextual second tier above the main bar: everything specific to the active tool or selection. It holds
 * the active tool's one-line hint, its subtype/shape sub-toggle (Pin's POI|Quick, Region's rect|ellipse,
 * Measure's ruler|compass), the colour swatch (where a colour applies), a selected path's line/thickness/curve
 * editors, and delete (with a selection). Hidden entirely when there is nothing to show, so nothing floats above
 * the bar in plain select. Sections are divider-separated. Theme-tokened + frosted.
 */

export function MapToolSubStrip() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const regionKind = useMapStore((state) => state.regionKind);
   const regularSides = useMapStore((state) => state.regularSides);
   const measureKind = useMapStore((state) => state.measureKind);
   const selectedPinId = useMapStore((state) => state.selectedPinId);
   const selectedRegionId = useMapStore((state) => state.selectedRegionId);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const selectedMeasurementId = useMapStore((state) => state.selectedMeasurementId);
   const pins = useMapStore((state) => state.pins);
   const regions = useMapStore((state) => state.regions);
   const paths = useMapStore((state) => state.map?.paths);
   const measurements = useMapStore((state) => state.map?.measurements);
   const editable = useMapEditable();
   const { setTool, setRegionKind, setRegularSides, setMeasureKind, deleteSelection } = useMapActions();

   // The locked View mode shows nothing authoring: no swatch, sub-toggles, path editors, or delete.
   if (!editable) return null;

   const selectedPath = tool === 'select' && selectedPathId ? paths?.find((path) => path.id === selectedPathId) : undefined;

   // The swatch applies where a colour is set: a colour-bearing placement tool, or a colour-bearing selection
   // (a POI, region, path, or measurement - a quick stamp draws its colour from the legend).
   const hasSelection = selectedPinId !== null || selectedRegionId !== null || selectedPathId !== null || selectedMeasurementId !== null;
   const selectionColorable =
      (selectedRegionId !== null && regions.some((region) => region.id === selectedRegionId)) ||
      (selectedPinId !== null && pins.some((pin) => pin.id === selectedPinId && pin.kind === 'poi')) ||
      (selectedPathId !== null && !!paths?.some((path) => path.id === selectedPathId)) ||
      (selectedMeasurementId !== null && !!measurements?.some((measurement) => measurement.id === selectedMeasurementId));
   const showSwatch = tool === 'poi' || tool === 'region' || tool === 'path' || tool === 'measure' || (tool === 'select' && selectionColorable);
   const showDelete = tool === 'select' && hasSelection;

   const hint =
      tool === 'poi' ? t('MapView.tool.poiHint')
      : tool === 'quick' ? t('MapView.tool.quickHint')
      : tool === 'region' ? (regionKind === 'polygon' ? t('MapView.tool.freeformHint') : regionKind === 'path' ? t('MapView.tool.curveHint') : t('MapView.tool.regionHint'))
      : tool === 'calibrate' ? t('MapView.scale.pickHint')
      : tool === 'path' ? t('MapView.path.hint')
      : tool === 'measure' ? (measureKind === 'compass' ? t('MapView.measure.compassHint') : t('MapView.measure.rulerHint'))
      : null;

   const sections: ReactNode[] = [];
   if (hint) sections.push(<span className="text-xs text-muted-foreground">{hint}</span>);
   if (tool === 'poi' || tool === 'quick') {
      sections.push(
         <>
            <SubToggle active={tool === 'poi'} title={t('MapView.tool.poi')} label={t('MapView.tool.poi')} onClick={() => setTool('poi')}>
               <MapPin className="h-3.5 w-3.5" />
            </SubToggle>
            <SubToggle active={tool === 'quick'} title={t('MapView.tool.quick')} label={t('MapView.tool.quick')} onClick={() => setTool('quick')}>
               <Stamp className="h-3.5 w-3.5" />
            </SubToggle>
         </>,
      );
   }
   if (tool === 'region') {
      sections.push(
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
      sections.push(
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
   if (showSwatch) sections.push(<MapColorSwatch />);
   if (selectedPath) sections.push(<MapPathEditControls path={selectedPath} />);
   if (showDelete) {
      sections.push(
         <button
            type="button"
            onClick={() => void deleteSelection()}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={t('MapView.tool.deleteSelection')}
            aria-label={t('MapView.tool.deleteSelection')}
         >
            <Trash2 className="h-4 w-4" />
         </button>,
      );
   }
   if (sections.length === 0) return null;

   return (
      <div className={cn('flex items-center gap-1.5 rounded-lg px-2 py-1.5', MAP_FROST)}>
         {sections.map((section, index) => (
            <Fragment key={index}>
               {index > 0 ? <span className="mx-0.5 h-5 w-px shrink-0 bg-border" aria-hidden /> : null}
               {section}
            </Fragment>
         ))}
      </div>
   );
}

/** A compact styled stepper for a regular polygon's side count: −/+ buttons around a readout, clamped to range. */
function SidesStepper({ sides, onChange, label }: { sides: number; onChange: (sides: number) => void; label: string }) {
   const stepClass =
      'flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-muted-foreground';
   return (
      <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label={label}>
         <button type="button" onClick={() => onChange(sides - 1)} disabled={sides <= MIN_REGULAR_SIDES} title={label} aria-label={`${label} −`} className={stepClass}>
            <Minus className="h-3.5 w-3.5" />
         </button>
         <span className="min-w-4 text-center text-xs tabular-nums text-foreground" aria-live="polite">{sides}</span>
         <button type="button" onClick={() => onChange(sides + 1)} disabled={sides >= MAX_REGULAR_SIDES} title={label} aria-label={`${label} +`} className={stepClass}>
            <Plus className="h-3.5 w-3.5" />
         </button>
      </div>
   );
}

/** A compact labeled toggle for a tool's sub-option (subtype / shape). */
function SubToggle({ active, title, label, onClick, children }: { active: boolean; title: string; label: string; onClick: () => void; children: ReactNode }) {
   return (
      <button
         type="button"
         onClick={onClick}
         title={title}
         aria-label={title}
         aria-pressed={active}
         className={cn(
            'flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            active ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
         )}
      >
         {children}
         <span>{label}</span>
      </button>
   );
}
