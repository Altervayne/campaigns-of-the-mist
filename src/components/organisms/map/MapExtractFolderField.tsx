// -- React Imports --
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronRight, Folder, FolderInput, Home } from 'lucide-react';

// -- Component Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Scroller } from '@/components/ui/Scroller';

// -- Drawer Data Imports --
import { getBreadcrumb, getChildFolders, getDrawerFolderTreeVersion, subscribeDrawerFolderTree } from '@/lib/drawer/drawerFolderTree';

/*
 * The folder target for the Extract dialog: a compact trigger showing the chosen drawer folder's path, opening a
 * popover to browse the folder tree and pick a destination. Reads the in-memory folder-tree cache (synchronous,
 * re-derived on every drawer mutation), so navigation is instant and never queries. Secondary by design - the
 * fast path is name then Extract; changing the folder is optional. Chrome on app-theme tokens.
 */

interface MapExtractFolderFieldProps {
   value: string | null;
   onChange: (folderId: string | null) => void;
}

export function MapExtractFolderField({ value, onChange }: MapExtractFolderFieldProps) {
   const { t } = useTranslation();
   const [open, setOpen] = useState(false);
   // The folder currently browsed inside the popover (independent of the committed value until a pick).
   const [browseId, setBrowseId] = useState<string | null>(value);

   // Recompute the label/list whenever the folder cache changes (a rename/move while the dialog is open).
   const version = useSyncExternalStore(subscribeDrawerFolderTree, getDrawerFolderTreeVersion);

   const valuePath = useMemo(() => {
      void version;
      const names = getBreadcrumb(value).map((folder) => folder.name);
      return names.length > 0 ? names.join(' / ') : t('Drawer.root');
   }, [value, version, t]);

   const browseChildren = useMemo(() => { void version; return getChildFolders(browseId); }, [browseId, version]);
   const browseCrumbs = useMemo(() => { void version; return getBreadcrumb(browseId); }, [browseId, version]);

   const commit = (folderId: string | null) => { onChange(folderId); setOpen(false); };

   const crumbClass = 'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';

   return (
      <Popover open={open} onOpenChange={(next) => { if (next) setBrowseId(value); setOpen(next); }}>
         <PopoverTrigger asChild>
            <button
               type="button"
               className="flex w-full items-center gap-2 rounded-md border border-border bg-transparent px-2.5 py-1.5 text-left text-sm text-foreground transition-colors hover:border-primary"
            >
               <FolderInput className="h-4 w-4 shrink-0 text-muted-foreground" />
               <span className="min-w-0 flex-1 truncate">{valuePath}</span>
            </button>
         </PopoverTrigger>
         <PopoverContent align="start" className="w-72 p-0" onPointerDown={(event) => event.stopPropagation()}>
            {/* Breadcrumb into the browsed folder. */}
            <Scroller orientation="horizontal" className="border-b border-border" viewportClassName="px-2 py-1.5">
               <div className="flex w-max items-center gap-1">
                  <button type="button" onClick={() => setBrowseId(null)} className={crumbClass} aria-label={t('Drawer.root')}>
                     <Home className="h-3.5 w-3.5" />
                  </button>
                  {browseCrumbs.map((folder) => (
                     <span key={folder.id} className="flex shrink-0 items-center gap-1">
                        <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <button type="button" onClick={() => setBrowseId(folder.id)} className={crumbClass}>{folder.name}</button>
                     </span>
                  ))}
               </div>
            </Scroller>

            {/* Child folders of the browsed level; a folder drills in. */}
            <Scroller className="max-h-56" viewportClassName="p-1">
               {browseChildren.length === 0 ? (
                  <div className="px-2 py-4 text-center text-xs text-muted-foreground">{t('Drawer.noSubfolders')}</div>
               ) : (
                  browseChildren.map((folder) => (
                     <button
                        key={folder.id}
                        type="button"
                        onClick={() => setBrowseId(folder.id)}
                        className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-muted"
                     >
                        <Folder className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                     </button>
                  ))
               )}
            </Scroller>

            {/* Commit the browsed level as the destination. */}
            <div className="border-t border-border p-2">
               <button
                  type="button"
                  onClick={() => commit(browseId)}
                  className="w-full rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
               >
                  {browseId ? t('Drawer.selectThisFolder') : t('Drawer.Actions.selectRoot')}
               </button>
            </div>
         </PopoverContent>
      </Popover>
   );
}
