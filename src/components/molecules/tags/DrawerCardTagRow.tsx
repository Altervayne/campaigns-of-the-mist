// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Plus } from 'lucide-react';

// -- Component Imports --
import { TagChip } from './TagChip';
import { TagPickerPopover } from './TagPickerPopover';

// -- Hook Imports --
import { useEntityTags } from '@/hooks/tags/useEntityTags';

// -- Local Imports --
import { shouldRenderTagRow } from './tagPickerFilter';

// -- Type Imports --
import type { TaggableEntityType } from '@/lib/tags/tagRecords';

/*
 * The applied-tag chip row on a drawer card: each tag in its own display mode, reactive via
 * {@link useEntityTags} so a toggle / rename / soft-delete flows through with no re-fetch. When editable a
 * trailing "+" opens the shared picker (labelled while the row is empty, bare once tags fill it). Only the
 * "+" stops pointer propagation, so it never starts a card drag - the chips stay part of the draggable body.
 */
export function DrawerCardTagRow({
   entityType,
   entityId,
   editable = false,
}: {
   entityType: TaggableEntityType;
   entityId: string;
   editable?: boolean;
}) {
   const { t } = useTranslation();
   const { tags } = useEntityTags(entityType, entityId);

   if (!shouldRenderTagRow(editable, tags.length)) return null;

   return (
      <div className="flex flex-wrap items-center gap-1 px-1">
         {tags.map((tag) => (
            <TagChip key={tag.id} tag={tag} size="sm" />
         ))}
         {editable && (
            <TagPickerPopover entityType={entityType} entityId={entityId}>
               <button
                  type="button"
                  aria-label={t('SettingsDialog.tags.picker.addTags')}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => event.stopPropagation()}
                  className="inline-flex h-5 cursor-pointer items-center gap-1 rounded-md border border-dashed border-border px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
               >
                  <Plus className="h-3 w-3" />
                  {tags.length === 0 && <span>{t('SettingsDialog.tags.picker.addTags')}</span>}
               </button>
            </TagPickerPopover>
         )}
      </div>
   );
}
