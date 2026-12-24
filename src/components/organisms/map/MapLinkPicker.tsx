// -- React Imports --
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Map as MapIcon } from 'lucide-react';

// -- Component Imports --
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Scroller } from '@/components/ui/Scroller';

// -- Map Data Imports --
import { evaluateLinkCandidates, type LinkCandidate } from '@/lib/maps/mapCycle';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/*
 * The maps picker for the Link flow: a flat, searchable list of every standalone root map, evaluated against the
 * host tree so the ones that would loop (the current map itself, or a map that links back into it) show DISABLED
 * with their reason rather than vanishing. Picking a valid row hands its id + name back; the host runs the link
 * (and any destructive-reap confirm). Chrome on app-theme tokens. Reused by Link, Change linked map, and the
 * broken-link Fix repair - the caller only varies the title.
 */

interface MapLinkPickerProps {
   /** The lineage root of the region's host node; candidates are evaluated for cycles against it. */
   hostRootId: string;
   /** The picker heading (Link / Change / Fix vary the wording). */
   title: string;
   onPick: (mapId: string, name: string) => void;
   onClose: () => void;
}

export function MapLinkPicker({ hostRootId, title, onPick, onClose }: MapLinkPickerProps) {
   const { t } = useTranslation();
   const [search, setSearch] = useState('');
   const [candidates, setCandidates] = useState<LinkCandidate[] | null>(null);

   useEffect(() => {
      let alive = true;
      void evaluateLinkCandidates(hostRootId).then((list) => { if (alive) setCandidates(list); });
      return () => { alive = false; };
   }, [hostRootId]);

   const filtered = useMemo(() => {
      if (!candidates) return [];
      const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return candidates;
      return candidates.filter((candidate) => {
         const name = (candidate.name.trim() || t('Tabs.untitled')).toLowerCase();
         return tokens.every((token) => name.includes(token));
      });
   }, [candidates, search, t]);

   const reasonLabel = (candidate: LinkCandidate): string =>
      candidate.reason === 'self' ? t('MapView.linkPicker.reasonSelf') : t('MapView.linkPicker.reasonCycle');

   return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
         <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
            <DialogHeader className="border-b border-border px-4 py-3">
               <DialogTitle className="type-name pr-6 font-semibold">{title}</DialogTitle>
            </DialogHeader>
            <input
               autoFocus
               value={search}
               onChange={(event) => setSearch(event.target.value)}
               placeholder={t('MapView.linkPicker.placeholder')}
               className="h-10 w-full shrink-0 border-b border-border bg-transparent px-3 text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            <Scroller className="max-h-72" viewportClassName="p-1">
               {candidates && filtered.length === 0 ? (
                  <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('MapView.linkPicker.empty')}</div>
               ) : null}
               {filtered.map((candidate) => {
                  const name = candidate.name.trim() || t('Tabs.untitled');
                  return (
                     <button
                        key={candidate.mapId}
                        type="button"
                        disabled={candidate.invalid}
                        onClick={() => onPick(candidate.mapId, name)}
                        className={cn(
                           'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-popover-foreground',
                           candidate.invalid ? 'cursor-default opacity-60' : 'cursor-pointer hover:bg-accent hover:text-accent-foreground',
                        )}
                     >
                        <MapIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="flex min-w-0 flex-1 flex-col">
                           <span className="truncate">{name}</span>
                           {candidate.invalid ? <span className="truncate text-xs text-muted-foreground">{reasonLabel(candidate)}</span> : null}
                        </span>
                     </button>
                  );
               })}
            </Scroller>
         </DialogContent>
      </Dialog>
   );
}
