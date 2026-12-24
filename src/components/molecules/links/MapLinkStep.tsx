// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Map as MapIcon, MapPin } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { loadMapLinkChildren, type MapLinkChildren } from '@/lib/maps/mapLinkPicker';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';
import { LinkPickerStep } from './LinkPickerStep';
import { STEP_ITEM_CLASS } from './linkPickerStyles';

// -- Type Imports --
import type { LinkPickerStepProps } from '@/features/ui/linkPicker';

/**
 * The steps after a map is picked: link to THIS node (`cotm://map/<nodeId>`), link to one of its POIs
 * (`cotm://map/<nodeId>#<pinId>`), or drill into a sub-area (its child node) and repeat. The trail's leaf is
 * the shown node; back pops one level, or returns to the list at the root. Chrome, not paper - same app-theme
 * tokens as the list it replaces.
 */
export function MapLinkStep({ source, fill, onPick, onBack }: LinkPickerStepProps) {
   const { t } = useTranslation();
   const [trail, setTrail] = useState([{ id: source.id, name: source.name }]);
   const node = trail[trail.length - 1];

   const drill = (area: { childMapId: string; label: string }): void =>
      setTrail((steps) => [...steps, { id: area.childMapId, name: area.label.trim() || t('MapView.region.untitled') }]);

   return (
      <MapNodeStep
         key={node.id}
         trail={trail}
         node={node}
         fill={fill}
         onBack={() => (trail.length > 1 ? setTrail(trail.slice(0, -1)) : onBack())}
         onDrill={drill}
         onPickNode={() => onPick({ kind: 'entity', entity: 'map', id: node.id }, node.name)}
         onPickPoi={(poiId, name) => onPick({ kind: 'entity', entity: 'map', id: node.id, pin: poiId }, name)}
      />
   );
}

/** The places of one node of the tree: the node itself, its POIs, and its sub-areas to drill into. */
function MapNodeStep({
   trail,
   node,
   fill,
   onBack,
   onDrill,
   onPickNode,
   onPickPoi,
}: {
   trail: { id: string; name: string }[];
   node: { id: string; name: string };
   fill?: boolean;
   onBack: () => void;
   onDrill: (area: { childMapId: string; label: string }) => void;
   onPickNode: () => void;
   onPickPoi: (poiId: string, name: string) => void;
}) {
   const { t } = useTranslation();
   const [children, setChildren] = useState<MapLinkChildren | null>(null);

   // Load the shown node's POIs + sub-areas. Keyed by node id at the mount site, so a drill/back remounts
   // this fresh (children back to null) rather than briefly showing the previous node's children.
   useEffect(() => {
      let alive = true;
      void loadMapLinkChildren(node.id).then((result) => {
         if (alive) setChildren(result);
      });
      return () => { alive = false; };
   }, [node.id]);

   const atRoot = trail.length === 1;
   const linkHere = atRoot ? t('NoteView.linkPicker.mapStep.linkToMap') : t('NoteView.linkPicker.mapStep.linkToArea');
   const isEmpty = children !== null && children.pois.length === 0 && children.areas.length === 0;

   return (
      <LinkPickerStep title={node.name} fill={fill} onBack={onBack}>
         <Scroller className={cn(fill ? 'min-h-0 flex-1' : 'max-h-72')} viewportClassName="p-1">
            <div className="flex flex-col gap-1">
            <button type="button" onClick={onPickNode} className={STEP_ITEM_CLASS}>
               <MapIcon className="h-4 w-4 shrink-0" />
               <span className="truncate">{linkHere}</span>
            </button>

            {children === null ? null : (
               <>
                  {children.pois.length > 0 ? (
                     <>
                        <div className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{t('NoteView.linkPicker.mapStep.poisLabel')}</div>
                        {children.pois.map((poi) => {
                           const name = poi.name.trim() || t('MapView.poi.untitled');
                           return (
                              <button key={poi.id} type="button" onClick={() => onPickPoi(poi.id, name)} className={STEP_ITEM_CLASS}>
                                 <MapPin className="h-4 w-4 shrink-0" />
                                 <span className="truncate">{name}</span>
                              </button>
                           );
                        })}
                     </>
                  ) : null}

                  {children.areas.length > 0 ? (
                     <>
                        <div className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{t('NoteView.linkPicker.mapStep.areasLabel')}</div>
                        {children.areas.map((area) => (
                           <button key={area.childMapId} type="button" onClick={() => onDrill(area)} className={STEP_ITEM_CLASS}>
                              <MapIcon className="h-4 w-4 shrink-0" />
                              <span className="min-w-0 flex-1 truncate text-left">{area.label.trim() || t('MapView.region.untitled')}</span>
                              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                           </button>
                        ))}
                     </>
                  ) : null}

                  {isEmpty ? <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('NoteView.linkPicker.mapStep.empty')}</div> : null}
               </>
            )}
            </div>
         </Scroller>
      </LinkPickerStep>
   );
}
