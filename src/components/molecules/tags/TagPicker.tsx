// -- React Imports --
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';
import { Check, Plus } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { TagGlyph } from './TagGlyph';
import { Scroller } from '@/components/ui/Scroller';

// -- Hook Imports --
import { useActiveTags } from '@/hooks/tags/useActiveTags';
import { useEntityTags } from '@/hooks/tags/useEntityTags';
import { useTagActions } from '@/lib/stores/tagsStore';

// -- Local Imports --
import { canCreateTag, filterTags } from './tagPickerFilter';
import { DEFAULT_TAG_DISPLAY } from '@/lib/tags/tagRecords';

// -- Type Imports --
import type { TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * The shared apply popover core: a searchable list of the tag library where toggling a row applies or
 * removes it on one entity `(entityType, entityId)`. Search narrows by name and description; a query that
 * matches no existing tag surfaces a "create" row that mints a minimal tag and applies it in one move, so
 * a new tag never means leaving the drawer. Multi-toggle - the list stays open, so several tags land in one
 * pass. Host-agnostic: the drawer wraps it in a popover today, maps / board elements later. App-token chrome.
 */

/** Default icon a quick-minted tag wears, matching the library manager's new-tag default. */
const INLINE_CREATE_ICON = 'tag';

const ITEM_CLASS =
   'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none data-[selected=true]:bg-muted';

export function TagPicker({
   entityType,
   entityId,
   fill,
}: {
   entityType: TaggableEntityType;
   entityId: string;
   /** Fill the parent's height (a mobile full-height sheet) instead of the desktop popover's fixed cap. */
   fill?: boolean;
}) {
   const { t } = useTranslation();
   const library = useActiveTags();
   const { tags: applied, toggle, assign } = useEntityTags(entityType, entityId);
   const { create } = useTagActions();
   const [search, setSearch] = useState('');

   const appliedIds = useMemo(() => new Set(applied.map((tag) => tag.id)), [applied]);
   const filtered = useMemo(() => filterTags(library, search), [library, search]);
   const offerCreate = useMemo(() => canCreateTag(library, search), [library, search]);

   // Mint a minimal tag from the query and apply it at once, then clear the search so it reads as applied
   // in the full list.
   const handleCreate = async (): Promise<void> => {
      const name = search.trim();
      if (!name) return;
      const created = await create({ name, icon: INLINE_CREATE_ICON, display: DEFAULT_TAG_DISPLAY });
      await assign(created.id);
      setSearch('');
   };

   const showEmpty = filtered.length === 0 && !offerCreate;

   return (
      <Command
         shouldFilter={false}
         className={cn(
            '[&_[cmdk-item]_svg]:shrink-0',
            fill && 'flex min-h-0 flex-1 flex-col',
         )}
      >
         <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={t('SettingsDialog.tags.picker.placeholder')}
            className="h-10 w-full shrink-0 border-b border-border bg-transparent px-3 text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
         />
         <Scroller className={cn(fill ? 'min-h-0 flex-1' : 'max-h-72')} viewportClassName="p-1">
         <Command.List>
            {showEmpty && <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('SettingsDialog.tags.picker.empty')}</div>}

            {filtered.map((tag) => {
               const isApplied = appliedIds.has(tag.id);
               return (
                  <Command.Item key={tag.id} value={`tag:${tag.id}`} onSelect={() => void toggle(tag.id)} className={ITEM_CLASS}>
                     <TagGlyph tag={tag} className="h-5 w-5" />
                     <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">{tag.name}</span>
                        {tag.description && <span className="truncate text-xs text-muted-foreground">{tag.description}</span>}
                     </span>
                     {isApplied && <Check className="h-4 w-4 text-primary" />}
                  </Command.Item>
               );
            })}

            {offerCreate && (
               <Command.Item value="__create__" onSelect={() => void handleCreate()} className={ITEM_CLASS}>
                  <Plus className="h-4 w-4" />
                  <span className="truncate">{t('SettingsDialog.tags.picker.create', { name: search.trim() })}</span>
               </Command.Item>
            )}
         </Command.List>
         </Scroller>
      </Command>
   );
}
