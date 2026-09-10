// -- React Imports --
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';
import { Check } from 'lucide-react';

// -- Utils Imports --
import { getItemTypeIcon } from '@/lib/utils/drawer-icons';

// -- Component Imports --
import { Scroller } from '@/components/ui/Scroller';

// -- Store Imports --
import { useTagActions } from '@/lib/stores/tagsStore';

// -- Data Layer Imports --
import { queryItems } from '@/lib/drawer/drawerRepository';

// -- Type Imports --
import type { DrawerItemSummary } from '@/lib/drawer/drawerRepository';

/*
 * The member-side apply surface: a searchable list of drawer items where toggling a row applies or removes
 * the tag on that item. Mirrors {@link TagPicker}, but the roles invert - one tag, many entities. Candidates
 * are loaded once; search narrows by name in memory. Multi-toggle - the list stays open, and each item's
 * check flips off the tag write revision. App-token chrome.
 */

const ITEM_CLASS =
   'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground';

export function TagMemberPicker({ tagId, memberIds }: { tagId: string; memberIds: Set<string> }) {
   const { t } = useTranslation();
   const { assign, unassign } = useTagActions();
   const [candidates, setCandidates] = useState<DrawerItemSummary[]>([]);
   const [search, setSearch] = useState('');

   useEffect(() => {
      let cancelled = false;
      void (async () => {
         const items = await queryItems({ sort: { by: 'updatedAt', direction: 'desc' } });
         if (!cancelled) setCandidates(items);
      })();
      return () => { cancelled = true; };
   }, []);

   const filtered = useMemo(() => {
      const needle = search.trim().toLowerCase();
      if (!needle) return candidates;
      return candidates.filter((item) => item.name.toLowerCase().includes(needle));
   }, [candidates, search]);

   return (
      <Command shouldFilter={false} className="[&_[cmdk-item]_svg]:shrink-0">
         <Command.Input
            autoFocus
            value={search}
            onValueChange={setSearch}
            placeholder={t('SettingsDialog.tags.memberPicker.placeholder')}
            className="h-10 w-full shrink-0 border-b border-border bg-transparent px-3 text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
         />
         <Scroller className="max-h-72" viewportClassName="p-1">
         <Command.List>
            {filtered.length === 0 && (
               <div className="px-2 py-6 text-center text-sm text-muted-foreground">{t('SettingsDialog.tags.memberPicker.empty')}</div>
            )}

            {filtered.map((item) => {
               const isMember = memberIds.has(item.id);
               return (
                  <Command.Item
                     key={item.id}
                     value={`item:${item.id}`}
                     onSelect={() => void (isMember ? unassign('drawerItem', item.id, tagId) : assign('drawerItem', item.id, tagId))}
                     className={ITEM_CLASS}
                  >
                     {getItemTypeIcon(item.type)}
                     <span className="min-w-0 flex-1 truncate">{item.name}</span>
                     {isMember && <Check className="h-4 w-4 text-primary" />}
                  </Command.Item>
               );
            })}
         </Command.List>
         </Scroller>
      </Command>
   );
}
