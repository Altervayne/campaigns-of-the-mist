// -- React Imports --
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Library Imports --
import toast from 'react-hot-toast';
import { Command } from 'cmdk';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Scroller } from '@/components/ui/Scroller';

// -- Component Imports --
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';

// -- Store / Data Imports --
import { useTagActions } from '@/lib/stores/tagsStore';
import { listMembers } from '@/lib/tags/tagRepository';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

const ITEM_CLASS =
   'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground';

interface MergeTagDialogProps {
   /** The tag being merged away (the row the action was invoked on). */
   loser: TagRecord;
   /** The active library, for choosing the survivor. */
   tags: TagRecord[];
   onClose: () => void;
}

/*
 * Merges the invoked tag into a survivor chosen from the rest of the library: first pick the survivor, then
 * confirm moving the loser's memberships and deleting it. The store's merge re-points memberships (deduped)
 * and purges the loser in one transaction. Member count is read from the tag's side for the confirm copy.
 * Mounted per merge and keyed by the loser, so each open starts from the initial state. App-token chrome.
 */
export function MergeTagDialog({ loser, tags, onClose }: MergeTagDialogProps) {
   const { t } = useTranslation();
   const { merge } = useTagActions();
   const [survivor, setSurvivor] = useState<TagRecord | null>(null);
   const [search, setSearch] = useState('');
   const [memberCount, setMemberCount] = useState(0);

   // Read the loser's membership count for the confirm copy.
   useEffect(() => {
      let cancelled = false;
      void listMembers(loser.id).then((rows) => { if (!cancelled) setMemberCount(rows.length); });
      return () => { cancelled = true; };
   }, [loser.id]);

   const candidates = useMemo(() => {
      const others = tags.filter((tag) => tag.id !== loser.id);
      const needle = search.trim().toLowerCase();
      return needle ? others.filter((tag) => tag.name.toLowerCase().includes(needle)) : others;
   }, [tags, loser.id, search]);

   const confirmMerge = (): void => {
      if (!survivor) return;
      void merge(survivor.id, [loser.id]).then(() => toast.success(t('Notifications.tag.merged')));
      onClose();
   };

   return (
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
         <DialogContent className="sm:max-w-md">
            {survivor === null ? (
               <>
                  <DialogHeader>
                     <DialogTitle>{t('SettingsDialog.tags.mergeTitle', { name: loser.name })}</DialogTitle>
                     <DialogDescription>{t('SettingsDialog.tags.mergePickSurvivor')}</DialogDescription>
                  </DialogHeader>
                  <Command shouldFilter={false} className="[&_[cmdk-item]_svg]:shrink-0 rounded-md border border-border">
                     <Command.Input
                        autoFocus
                        value={search}
                        onValueChange={setSearch}
                        placeholder={t('SettingsDialog.tags.mergeSearchPlaceholder')}
                        className="h-10 w-full shrink-0 border-b border-border bg-transparent px-3 text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
                     />
                     <Scroller className="max-h-72" viewportClassName="p-1">
                        <Command.List>
                           {candidates.length === 0 && (
                              <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('SettingsDialog.tags.mergeNoCandidates')}</div>
                           )}
                           {candidates.map((tag) => (
                              <Command.Item key={tag.id} value={`tag:${tag.id}`} onSelect={() => setSurvivor(tag)} className={ITEM_CLASS}>
                                 <TagGlyph tag={tag} className="h-6 w-6" />
                                 <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                              </Command.Item>
                           ))}
                        </Command.List>
                     </Scroller>
                  </Command>
               </>
            ) : (
               <>
                  <DialogHeader>
                     <DialogTitle>{t('SettingsDialog.tags.mergeConfirmTitle')}</DialogTitle>
                     <DialogDescription>
                        {t('SettingsDialog.tags.mergeConfirmDescription', { count: memberCount, survivor: survivor.name, loser: loser.name })}
                     </DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                     <Button variant="outline" onClick={() => setSurvivor(null)} className="cursor-pointer">{t('Common.back')}</Button>
                     <Button
                        onClick={confirmMerge}
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                     >
                        {t('SettingsDialog.tags.mergeConfirmButton')}
                     </Button>
                  </DialogFooter>
               </>
            )}
         </DialogContent>
      </Dialog>
   );
}
