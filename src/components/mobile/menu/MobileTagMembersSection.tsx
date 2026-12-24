// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Plus, X } from 'lucide-react';

// -- Component Imports --
import { DrawerListRow } from '@/components/molecules/drawer/DrawerListRow';
import { TagMemberPicker } from '@/components/molecules/tags/TagMemberPicker';
import { MobileBottomSheet } from '@/components/mobile/shared/MobileBottomSheet';

// -- Hook Imports --
import { useTagMembers } from '@/hooks/tags/useTagMembers';
import { useTagActions } from '@/lib/stores/tagsStore';

/*
 * The tag's members on mobile: every drawer item carrying it, each with an always-visible remove (no hover on
 * touch), plus an "Add members" action opening the shared picker in a bottom sheet. Membership reconciles
 * through the store, so a toggle here or in the picker refreshes the list without a manual reload. The
 * desktop twin reveals remove on hover; this variant keeps it tappable. v1 covers drawer items only.
 */
export function MobileTagMembersSection({ tagId }: { tagId: string }) {
   const { t } = useTranslation();
   const { members, memberIds, loading } = useTagMembers(tagId);
   const { unassign } = useTagActions();
   const [pickerOpen, setPickerOpen] = useState(false);

   return (
      <div className="flex flex-col gap-1.5">
         <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
               {loading ? t('SettingsDialog.tags.members') : t('SettingsDialog.tags.membersCount', { count: members.length })}
            </span>
            <button
               type="button"
               onClick={() => setPickerOpen(true)}
               className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
               <Plus className="h-3.5 w-3.5" />{t('SettingsDialog.tags.addMembers')}
            </button>
         </div>

         {members.length === 0 && !loading ? (
            <p className="px-1 py-2 text-sm text-muted-foreground">{t('SettingsDialog.tags.membersEmpty')}</p>
         ) : (
            <div className="flex flex-col gap-0.5">
               {members.map((member) => (
                  <div key={member.id} className="flex items-center gap-1 rounded pr-1">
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
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                     >
                        <X className="h-4 w-4" />
                     </button>
                  </div>
               ))}
            </div>
         )}

         <MobileBottomSheet isOpen={pickerOpen} onClose={() => setPickerOpen(false)}>
            <div className="p-4 pb-3 border-b border-border">
               <h2 className="type-section-title">{t('SettingsDialog.tags.addMembers')}</h2>
            </div>
            <div className="pb-safe">
               <TagMemberPicker tagId={tagId} memberIds={memberIds} />
            </div>
         </MobileBottomSheet>
      </div>
   );
}
