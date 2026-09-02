// -- React Imports --
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import {
   AlignHorizontalDistributeCenter,
   AlignHorizontalJustifyCenter,
   AlignHorizontalJustifyEnd,
   AlignHorizontalJustifyStart,
   AlignVerticalDistributeCenter,
   AlignVerticalJustifyCenter,
   AlignVerticalJustifyEnd,
   AlignVerticalJustifyStart,
   BringToFront,
   Check,
   ImagePlus,
   Layers,
   SendToBack,
   Trash2,
} from 'lucide-react';

// -- Hook Imports --
import { useFileDrop } from '@/hooks/useFileDrop';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

// -- Type Imports --
import type { AlignEdge, DistributeAxis } from '@/lib/board/boardAlign';

/*
 * The assemble-mode toolbar: a bottom-center frosted bar (parity with the main map toolbar) shown while the
 * assemble tool is armed - even on a fresh node with no baked image, which is the only place a blank node
 * starts an assembly. Done drops back to pan; Add appends layers; restack/align/delete act on the selection;
 * Finalize bakes. Contextual groups appear with a selection. Theme-tokened, icon-only 28x28 segments.
 */

const ACCEPTED_IMAGES = '.png,.jpg,.jpeg,.webp,.gif,.avif';

const ALIGN_EDGES: { edge: AlignEdge; Icon: typeof AlignHorizontalJustifyStart; key: string }[] = [
   { edge: 'left', Icon: AlignHorizontalJustifyStart, key: 'alignLeft' },
   { edge: 'centerX', Icon: AlignHorizontalJustifyCenter, key: 'alignCenterX' },
   { edge: 'right', Icon: AlignHorizontalJustifyEnd, key: 'alignRight' },
   { edge: 'top', Icon: AlignVerticalJustifyStart, key: 'alignTop' },
   { edge: 'middleY', Icon: AlignVerticalJustifyCenter, key: 'alignMiddleY' },
   { edge: 'bottom', Icon: AlignVerticalJustifyEnd, key: 'alignBottom' },
];

const DISTRIBUTE_AXES: { axis: DistributeAxis; Icon: typeof AlignHorizontalDistributeCenter; key: string }[] = [
   { axis: 'horizontal', Icon: AlignHorizontalDistributeCenter, key: 'distributeH' },
   { axis: 'vertical', Icon: AlignVerticalDistributeCenter, key: 'distributeV' },
];

export function MapAssembleToolbar({ onBake }: { onBake: () => void }) {
   const { t } = useTranslation();
   const layerCount = useMapStore((state) => state.map?.assembly?.images?.length ?? 0);
   const selectedCount = useMapStore((state) => state.selectedAssemblyIds.length);
   const { setTool, addAssemblyImage, restackAssemblyImage, removeAssemblyImage, alignAssemblyImages, distributeAssemblyImages } = useMapActions();

   const onFiles = useCallback((files: File[]) => {
      void (async () => {
         for (const file of files) await addAssemblyImage(file);
      })();
   }, [addAssemblyImage]);
   const { getInputProps, openPicker } = useFileDrop({ onFiles, accept: ACCEPTED_IMAGES, multiple: true, noClick: true });

   const seg = (active: boolean) =>
      cn(
         'flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
         active ? 'bg-muted text-foreground ring-1 ring-inset ring-ring/40' : 'text-muted-foreground hover:text-foreground',
      );
   const divider = <span className="mx-1 h-5 w-px bg-border" aria-hidden />;
   const selectedId = useMapStore((state) => (state.selectedAssemblyIds.length === 1 ? state.selectedAssemblyIds[0] : null));

   return (
      <div className={cn('absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-xl p-1.5', MAP_FROST)}>
         <button type="button" onClick={() => setTool('select')} className={seg(false)} title={t('MapView.assemble.done')} aria-label={t('MapView.assemble.done')}>
            <Check className="h-4 w-4" />
         </button>

         {divider}
         <button type="button" onClick={openPicker} className={seg(false)} title={t('MapView.assemble.addImages')} aria-label={t('MapView.assemble.addImages')}>
            <ImagePlus className="h-4 w-4" />
         </button>

         {/* Restack (contextual): a single selected layer to front/back. */}
         {selectedId ? (
            <>
               {divider}
               <button type="button" onClick={() => restackAssemblyImage(selectedId, 'front')} className={seg(false)} title={t('MapView.assemble.bringToFront')} aria-label={t('MapView.assemble.bringToFront')}>
                  <BringToFront className="h-4 w-4" />
               </button>
               <button type="button" onClick={() => restackAssemblyImage(selectedId, 'back')} className={seg(false)} title={t('MapView.assemble.sendToBack')} aria-label={t('MapView.assemble.sendToBack')}>
                  <SendToBack className="h-4 w-4" />
               </button>
            </>
         ) : null}

         {/* Align + distribute (contextual): a multi-selection. */}
         {selectedCount >= 2 ? (
            <>
               {divider}
               {ALIGN_EDGES.map(({ edge, Icon, key }) => (
                  <button key={key} type="button" onClick={() => alignAssemblyImages(edge)} className={seg(false)} title={t(`MapView.assemble.${key}`)} aria-label={t(`MapView.assemble.${key}`)}>
                     <Icon className="h-4 w-4" />
                  </button>
               ))}
               {DISTRIBUTE_AXES.map(({ axis, Icon, key }) => (
                  <button
                     key={key}
                     type="button"
                     onClick={() => distributeAssemblyImages(axis)}
                     disabled={selectedCount < 3}
                     className={cn(seg(false), 'disabled:pointer-events-none disabled:opacity-40')}
                     title={t(`MapView.assemble.${key}`)}
                     aria-label={t(`MapView.assemble.${key}`)}
                  >
                     <Icon className="h-4 w-4" />
                  </button>
               ))}
            </>
         ) : null}

         {/* Delete (contextual): remove the selected layers. */}
         {selectedCount >= 1 ? (
            <>
               {divider}
               <button
                  type="button"
                  onClick={() => useMapStore.getState().selectedAssemblyIds.forEach((id) => removeAssemblyImage(id))}
                  className={cn(seg(false), 'hover:text-destructive')}
                  title={t('MapView.assemble.removeLayer')}
                  aria-label={t('MapView.assemble.removeLayer')}
               >
                  <Trash2 className="h-4 w-4" />
               </button>
            </>
         ) : null}

         {divider}
         <button
            type="button"
            onClick={onBake}
            disabled={layerCount === 0}
            className="flex h-7 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
            title={t('MapView.assemble.finalize')}
            aria-label={t('MapView.assemble.finalize')}
         >
            <Layers className="h-4 w-4" />
            {t('MapView.assemble.finalize')}
         </button>

         <input {...getInputProps()} />
      </div>
   );
}
