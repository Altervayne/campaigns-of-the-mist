// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

// -- Icon Imports --
import { ChevronRight, RotateCcw, Trash2 } from 'lucide-react';

// -- Component Imports --
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

interface DeletedTagsSectionProps {
   deletedTags: TagRecord[];
   onRestore: (id: string) => void;
   onPurge: (id: string) => void;
}

/*
 * The soft-deleted tags, in a collapsed-by-default section below the active list. Each deleted tag can be
 * restored (it and its memberships come back) or permanently deleted. Purge is final, so it routes through a
 * confirm. Hidden entirely when nothing is deleted.
 */
export function DeletedTagsSection({ deletedTags, onRestore, onPurge }: DeletedTagsSectionProps) {
   const { t } = useTranslation();
   const [expanded, setExpanded] = useState(false);
   const [pendingPurge, setPendingPurge] = useState<TagRecord | null>(null);

   if (deletedTags.length === 0) return null;

   return (
      <div className="flex flex-col gap-1 border-t border-border pt-3">
         <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
         >
            <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 transition-transform', expanded && 'rotate-90')} />
            {t('SettingsDialog.tags.deletedHeading', { count: deletedTags.length })}
         </button>

         {expanded && (
            <div className="flex flex-col gap-1">
               {deletedTags.map((tag) => (
                  <div key={tag.id} className="flex items-center rounded-md py-1 hover:bg-muted">
                     <TagGlyph tag={tag} className="ml-3 h-8 w-8 opacity-60" />
                     <div className="flex min-w-0 flex-1 flex-col py-0.5 pl-2 pr-1">
                        <span className="truncate text-sm text-muted-foreground">{tag.name}</span>
                        {tag.description && <span className="truncate text-xs text-muted-foreground/70">{tag.description}</span>}
                     </div>
                     <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onRestore(tag.id)}
                        className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                     >
                        <RotateCcw className="mr-1 h-4 w-4" />{t('SettingsDialog.tags.restore')}
                     </Button>
                     <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setPendingPurge(tag)}
                        title={t('SettingsDialog.tags.purge')}
                        aria-label={t('SettingsDialog.tags.purge')}
                        className="mr-1 h-7 w-7 shrink-0 cursor-pointer text-destructive"
                     >
                        <Trash2 className="h-4 w-4" />
                     </Button>
                  </div>
               ))}
            </div>
         )}

         <AlertDialog open={pendingPurge !== null} onOpenChange={(open) => { if (!open) setPendingPurge(null); }}>
            <AlertDialogContent>
               <AlertDialogHeader>
                  <AlertDialogTitle>{t('SettingsDialog.tags.purgeConfirmTitle')}</AlertDialogTitle>
                  <AlertDialogDescription>
                     {t('SettingsDialog.tags.purgeConfirmDescription', { name: pendingPurge?.name ?? '' })}
                  </AlertDialogDescription>
               </AlertDialogHeader>
               <AlertDialogFooter>
                  <AlertDialogCancel className="cursor-pointer">{t('Common.cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                     onClick={() => { if (pendingPurge) onPurge(pendingPurge.id); setPendingPurge(null); }}
                     className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                  >
                     {t('SettingsDialog.tags.purgeConfirmButton')}
                  </AlertDialogAction>
               </AlertDialogFooter>
            </AlertDialogContent>
         </AlertDialog>
      </div>
   );
}
