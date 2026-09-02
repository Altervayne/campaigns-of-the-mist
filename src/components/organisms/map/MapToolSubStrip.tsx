// -- React Imports --
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Circle, DraftingCompass, MapPin, Ruler, Square, Stamp } from 'lucide-react';

// -- Component Imports --
import { MapPathEditControls } from './MapPathEditControls';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The contextual second tier above the main bar: the active tool's one-line explainer plus its sub-options.
 * Pin exposes the POI | Quick subtype toggle, Region the rect | ellipse shape toggle, and a selected path its
 * line-style + thickness + smoothness editors. Hidden entirely when the tool carries neither hint nor controls
 * (so nothing floats above the bar in plain select mode). Colour + delete live inline on the main bar, not here.
 * Sections are divider-separated. Theme-tokened + frosted.
 */

export function MapToolSubStrip() {
   const { t } = useTranslation();
   const tool = useMapStore((state) => state.tool);
   const regionKind = useMapStore((state) => state.regionKind);
   const measureKind = useMapStore((state) => state.measureKind);
   const selectedPathId = useMapStore((state) => state.selectedPathId);
   const paths = useMapStore((state) => state.map?.paths);
   const { setTool, setRegionKind, setMeasureKind } = useMapActions();

   const selectedPath = tool === 'select' && selectedPathId ? paths?.find((path) => path.id === selectedPathId) : undefined;

   const hint =
      tool === 'poi' ? t('MapView.tool.poiHint')
      : tool === 'quick' ? t('MapView.tool.quickHint')
      : tool === 'region' ? t('MapView.tool.regionHint')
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
   if (selectedPath) {
      sections.push(<MapPathEditControls path={selectedPath} />);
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
