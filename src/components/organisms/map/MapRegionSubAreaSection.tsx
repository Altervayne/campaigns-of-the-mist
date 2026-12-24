// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Link2, Link2Off, PackageOpen, RotateCcw, SquareArrowOutUpRight, Unlink, Wrench } from 'lucide-react';

// -- Library Imports --
import toast from 'react-hot-toast';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Map Data Imports --
import { resolveLinkTarget } from '@/lib/maps/mapBrokenLink';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MapRegion } from '@/lib/types/map';

/*
 * The region detail window's Sub-area controls: the EDIT-mode section (state + the Extract/Link/Change/Unlink/Fix
 * actions) and the VIEW-mode state indicator. Owned regions are the unmarked default; a linked region shows its
 * target and the actions to change or detach it; a broken link shows the repair pair (re-point / convert back to
 * an owned area). The flows themselves live in the shared coordinator (via `requestRegionOp`); this only chooses
 * which affordances to show for the region's current state. Chrome on app-theme tokens.
 */

/** The edit-section framing, matching the shared place window's built-in sections (participates in the column divider). */
const SECTION = 'flex flex-col gap-1.5 p-3';
const SECTION_LABEL = 'text-xs font-semibold uppercase tracking-wide text-muted-foreground';

/** Resolves a region's link state + target name for the affordance (both the pill sets and the async target read). */
function useRegionLinkInfo(region: MapRegion): { state: 'owned' | 'link' | 'broken'; targetName: string } {
   const { t } = useTranslation();
   const broken = useMapStore((store) => store.brokenLinkRegionIds).includes(region.id);
   const [resolvedName, setResolvedName] = useState('');

   useEffect(() => {
      if (region.target.kind !== 'link') return; // owned regions have no target map to resolve
      let alive = true;
      void resolveLinkTarget(region).then((node) => { if (alive) setResolvedName(node?.name.trim() || t('Tabs.untitled')); });
      return () => { alive = false; };
   }, [region, t]);

   const state = region.target.kind === 'owned' ? 'owned' : broken ? 'broken' : 'link';
   return { state, targetName: region.target.kind === 'link' ? resolvedName : '' };
}

const ACTION_ROW =
   'flex w-full items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted';

/** The edit-mode Sub-area section: a top-level framed section offering the state's authoring actions. */
export function MapRegionSubAreaEdit({ region }: { region: MapRegion }) {
   const { t } = useTranslation();
   const { requestRegionOp, convertRegionLink } = useMapActions();
   const openMapTab = useTabManagerStore((store) => store.actions.openMapTab);
   const extractable = useMapStore((store) => store.extractableRegionIds).includes(region.id);
   const { state, targetName } = useRegionLinkInfo(region);

   const unlink = () => { void convertRegionLink(region.id); toast.success(t('Notifications.map.linkConverted')); };

   return (
      <div className={SECTION}>
         <span className={SECTION_LABEL}>{t('MapView.subArea.label')}</span>

         {state === 'owned' ? (
            <div className="flex flex-col gap-1.5">
               {extractable ? (
                  <button type="button" className={ACTION_ROW} onClick={() => requestRegionOp('extract', region.id)}>
                     <PackageOpen className="h-4 w-4 shrink-0 text-muted-foreground" />
                     {t('MapView.subArea.extract')}
                  </button>
               ) : null}
               <button type="button" className={ACTION_ROW} onClick={() => requestRegionOp('link', region.id)}>
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {t('MapView.subArea.link')}
               </button>
            </div>
         ) : null}

         {state === 'link' ? (
            <div className="flex flex-col gap-1.5">
               <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  {t('MapView.subArea.linkedTo', { name: targetName })}
               </p>
               <button type="button" className={ACTION_ROW} onClick={() => requestRegionOp('link', region.id)}>
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {t('MapView.subArea.change')}
               </button>
               <button type="button" className={ACTION_ROW} onClick={() => region.target.kind === 'link' && void openMapTab(region.target.mapId)}>
                  <SquareArrowOutUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {t('MapView.subArea.openInTab')}
               </button>
               <button type="button" className={ACTION_ROW} onClick={unlink}>
                  <Unlink className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {t('MapView.subArea.unlink')}
               </button>
            </div>
         ) : null}

         {state === 'broken' ? (
            <div className="flex flex-col gap-1.5">
               <p className="flex items-center gap-1.5 text-sm text-destructive">
                  <Link2Off className="h-3.5 w-3.5 shrink-0" />
                  {t('MapView.subArea.brokenTitle')}
               </p>
               <p className="text-xs text-muted-foreground">{t('MapView.subArea.brokenBody')}</p>
               <button type="button" className={ACTION_ROW} onClick={() => requestRegionOp('link', region.id)}>
                  <Wrench className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {t('MapView.subArea.fixBroken')}
               </button>
               <button type="button" className={ACTION_ROW} onClick={unlink}>
                  <RotateCcw className="h-4 w-4 shrink-0 text-muted-foreground" />
                  {t('MapView.subArea.convert')}
               </button>
            </div>
         ) : null}
      </div>
   );
}

/** The view-mode indicator: a muted linked-map row (with Open in its own tab), or the broken-link state. Owned shows nothing. */
export function MapRegionSubAreaView({ region }: { region: MapRegion }) {
   const { t } = useTranslation();
   const openMapTab = useTabManagerStore((store) => store.actions.openMapTab);
   const { state, targetName } = useRegionLinkInfo(region);

   if (state === 'owned') return null;

   if (state === 'broken') {
      return (
         <p className={cn('flex items-center gap-1.5 text-sm text-destructive')}>
            <Link2Off className="h-3.5 w-3.5 shrink-0" />
            {t('MapView.subArea.brokenTitle')}
         </p>
      );
   }

   return (
      <div className="flex items-center justify-between gap-2">
         <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <Link2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t('MapView.subArea.linkedTo', { name: targetName })}</span>
         </span>
         <button
            type="button"
            onClick={() => region.target.kind === 'link' && void openMapTab(region.target.mapId)}
            className="flex shrink-0 items-center gap-1 rounded-sm border border-border px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
         >
            <SquareArrowOutUpRight className="h-3.5 w-3.5" />
            {t('MapView.subArea.openInTab')}
         </button>
      </div>
   );
}
