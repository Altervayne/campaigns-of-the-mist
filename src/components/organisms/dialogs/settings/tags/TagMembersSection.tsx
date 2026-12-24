// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Icon Imports --
import { Plus, X } from 'lucide-react';

// -- Component Imports --
import { DrawerListRow } from '@/components/molecules/drawer/DrawerListRow';
import { TagMemberPicker } from '@/components/molecules/tags/TagMemberPicker';

// -- Hook Imports --
import { useTagMembers } from '@/hooks/tags/useTagMembers';
import { useTagActions } from '@/lib/stores/tagsStore';

/*
 * The tag's members: every drawer item carrying it, each with a hover-revealed remove, plus an "Add members"
 * popover that tags more items from the tag's side. Membership reconciles through the store, so a toggle here
 * or in the picker refreshes the list without a manual reload. v1 covers drawer items only.
 */
export function TagMembersSection({ tagId }: { tagId: string }) {
   const { t } = useTranslation();
   const { members, loading } = useTagMembers(tagId);
   const { unassign } = useTagActions();
   const memberIds = new Set(members.map((member) => member.id));

   return (
      <div className="flex flex-col gap-1.5">
         <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
               {loading ? t('SettingsDialog.tags.members') : t('SettingsDialog.tags.membersCount', { count: members.length })}
            </span>
            <Popover>
               <PopoverTrigger asChild>
                  <button
                     type="button"
                     className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                     <Plus className="h-3.5 w-3.5" />{t('SettingsDialog.tags.addMembers')}
                  </button>
               </PopoverTrigger>
               <PopoverContent align="end" className="w-72 p-0" onPointerDown={(event) => event.stopPropagation()}>
                  <TagMemberPicker tagId={tagId} memberIds={memberIds} />
               </PopoverContent>
            </Popover>
         </div>

         {members.length === 0 && !loading ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">{t('SettingsDialog.tags.membersEmpty')}</p>
         ) : (
            <div className="flex flex-col gap-0.5">
               {members.map((member) => (
                  // The remove sits in its own trailing column (not an overlay), so it never lands on the date.
                  <div key={member.id} className="group/row flex items-center gap-1 rounded pr-1 hover:bg-muted">
                     <DrawerListRow
                        className="min-w-0 flex-1"
                        itemId={member.id}
                        type={member.type}
                        name={member.name}
                        game={member.game}
                        createdAt={member.createdAt}
                        updatedAt={member.updatedAt}
                        cardTypeClass={member.cardTypeClass}
                     />
                     <button
                        type="button"
                        aria-label={t('SettingsDialog.tags.removeMember')}
                        onClick={() => void unassign('drawerItem', member.id, tagId)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground group-hover/row:opacity-100 cursor-pointer"
                     >
                        <X className="h-4 w-4" />
                     </button>
                  </div>
               ))}
            </div>
         )}
      </div>
   );
}
