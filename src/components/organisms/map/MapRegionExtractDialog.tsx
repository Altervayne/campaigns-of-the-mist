// -- React Imports --
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MapExtractFolderField } from './MapExtractFolderField';

// -- Drawer Data Imports --
import { getItem, getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { DRAWER_ROOT_PARENT_ID } from '@/lib/drawer/drawerRecords';

/*
 * The Extract dialog: a light (non-destructive) prompt to promote an owned region's sub-area into a standalone
 * Drawer map. The name defaults to the region's label (selected, so the first keystroke replaces it) and the
 * folder defaults to the one holding the current map's own Drawer item (root fallback). Confirming hands the name
 * + folder to the host, which runs the op and surfaces the Open/Undo toast. Chrome on app-theme tokens.
 */

interface MapRegionExtractDialogProps {
   regionLabel: string;
   /** The current map's root id, used to default the destination folder to its own Drawer folder. */
   activeMapId: string | null;
   onExtract: (name: string, folderId: string | null) => void;
   onClose: () => void;
}

export function MapRegionExtractDialog({ regionLabel, activeMapId, onExtract, onClose }: MapRegionExtractDialogProps) {
   const { t } = useTranslation();
   const [name, setName] = useState(regionLabel);
   const [folderId, setFolderId] = useState<string | null>(null);
   const nameRef = useRef<HTMLInputElement>(null);

   // Default the folder to the current map's own Drawer folder (root when it has none / is unresolved).
   useEffect(() => {
      if (!activeMapId) return;
      let alive = true;
      void (async () => {
         const itemId = (await getMapItemIdMap()).get(activeMapId);
         const item = itemId ? await getItem(itemId) : undefined;
         if (alive && item) setFolderId(item.parentFolderId === DRAWER_ROOT_PARENT_ID ? null : item.parentFolderId);
      })();
      return () => { alive = false; };
   }, [activeMapId]);

   // Select the prefilled name so the first keystroke replaces it (mirrors the fresh-place window).
   useEffect(() => {
      const raf = requestAnimationFrame(() => { nameRef.current?.focus(); nameRef.current?.select(); });
      return () => cancelAnimationFrame(raf);
   }, []);

   const submit = () => onExtract(name, folderId);

   return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
         <DialogContent className="max-w-md">
            <DialogHeader>
               <DialogTitle>{t('MapView.extract.title')}</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">{t('MapView.extract.body', { name: regionLabel.trim() || t('MapView.region.untitled') })}</p>

            <label className="flex flex-col gap-1.5">
               <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('MapView.extract.nameLabel')}</span>
               <input
                  ref={nameRef}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit(); } }}
                  className="w-full rounded-sm border border-border bg-transparent px-2.5 py-1.5 text-sm text-foreground focus:border-primary focus:outline-none"
               />
            </label>

            <label className="flex flex-col gap-1.5">
               <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('MapView.extract.folderLabel')}</span>
               <MapExtractFolderField value={folderId} onChange={setFolderId} />
            </label>

            <div className="mt-1 flex justify-end gap-2">
               <button type="button" onClick={onClose} className="rounded-sm border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted">
                  {t('Common.cancel')}
               </button>
               <button type="button" onClick={submit} className="rounded-sm bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90">
                  {t('MapView.extract.confirm')}
               </button>
            </div>
         </DialogContent>
      </Dialog>
   );
}
