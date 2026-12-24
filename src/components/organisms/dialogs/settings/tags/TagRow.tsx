// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// -- Icon Imports --
import { Copy, GripVertical, Merge, MoreHorizontal, Pencil, Trash2, Upload } from 'lucide-react';

// -- Component Imports --
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { DRAWER_MENU_TRIGGER_CLASS } from '@/components/molecules/drawer/drawerMenuTrigger';

// -- Type Imports --
import type { SortableChildProps } from '@/components/dnd';
import type { TagRecord } from '@/lib/tags/tagRecords';

/** The drag listeners a row's grip carries (from the Sortable render props). */
export type TagDragHandleProps = Pick<SortableChildProps, 'dragAttributes' | 'dragListeners'>;

interface TagRowProps {
   tag: TagRecord;
   dragHandle?: TagDragHandleProps;
   onEdit: (id: string) => void;
   onDuplicate: (tag: TagRecord) => void;
   onExport: (tag: TagRecord) => void;
   onMerge: (tag: TagRecord) => void;
   onDelete: (tag: TagRecord) => void;
}

/*
 * One active-tag row: its identity glyph + name (with the description as a subtitle), a hover-revealed pencil for
 * one-click edit, a hover "..." menu (Edit / Duplicate / Export / Delete), and a hover grip that carries the
 * reorder listeners. The row body opens the editor; the grip and menu swallow their own clicks so neither fires it.
 */
export function TagRow({ tag, dragHandle, onEdit, onDuplicate, onExport, onMerge, onDelete }: TagRowProps) {
   const { t } = useTranslation();

   return (
      <div
         onClick={() => onEdit(tag.id)}
         className="group/row relative flex cursor-pointer items-center rounded-md py-1.5 hover:bg-muted"
      >
         {/* Hover-revealed grip carrying the drag listeners; its click is swallowed so a grip tap never edits. */}
         {dragHandle && (
            <button
               type="button"
               {...dragHandle.dragAttributes}
               {...dragHandle.dragListeners}
               onClick={(event) => event.stopPropagation()}
               title={t('SettingsDialog.tags.reorder')}
               aria-label={t('SettingsDialog.tags.reorder')}
               className="touch-target ml-1 flex h-6 w-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground"
            >
               <GripVertical className="h-4 w-4" />
            </button>
         )}

         <TagGlyph tag={tag} className={cn('h-8 w-8', dragHandle ? 'ml-1' : 'ml-3')} />

         {/* Name over the description subtitle; both truncate so a long description never wraps the row. */}
         <div className="flex min-w-0 flex-1 flex-col pl-2 pr-16">
            <span className="truncate text-sm text-foreground">{tag.name}</span>
            {tag.description && <span className="truncate text-xs text-muted-foreground">{tag.description}</span>}
         </div>

         {/* Hover-revealed pencil (left of the `...`) for one-click edit. */}
         <Button
            variant="ghost"
            size="icon"
            onClick={(event) => { event.stopPropagation(); onEdit(tag.id); }}
            title={t('Common.edit')}
            aria-label={t('Common.edit')}
            className={`absolute right-8 top-1/2 h-6 w-6 -translate-y-1/2 shrink-0 cursor-pointer opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 ${DRAWER_MENU_TRIGGER_CLASS}`}
         >
            <Pencil className="h-4 w-4" />
         </Button>

         <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(event) => event.stopPropagation()}>
               <Button
                  variant="ghost"
                  size="icon"
                  title={t('SettingsDialog.tags.actionsMenu')}
                  className={`absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 shrink-0 cursor-pointer opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 ${DRAWER_MENU_TRIGGER_CLASS}`}
               >
                  <MoreHorizontal className="h-4 w-4" />
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent onClick={(event) => event.stopPropagation()}>
               <DropdownMenuItem onClick={() => onEdit(tag.id)} className="cursor-pointer">
                  <Pencil className="mr-2 h-4 w-4" /><span>{t('Common.edit')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => onDuplicate(tag)} className="cursor-pointer">
                  <Copy className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.duplicate')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => onExport(tag)} className="cursor-pointer">
                  <Upload className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.export')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => onMerge(tag)} className="cursor-pointer">
                  <Merge className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.merge')}</span>
               </DropdownMenuItem>
               <DropdownMenuItem onClick={() => onDelete(tag)} variant="destructive" className="cursor-pointer">
                  <Trash2 className="mr-2 h-4 w-4" /><span>{t('SettingsDialog.tags.delete')}</span>
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
      </div>
   );
}
