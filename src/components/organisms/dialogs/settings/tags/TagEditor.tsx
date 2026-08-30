// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

// -- Icon Imports --
import { X } from 'lucide-react';

// -- Component Imports --
import { IconPicker } from '@/components/molecules/IconPicker';
import { ImageUploadControl } from '@/components/molecules/ImageUploadControl';
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';
import { TagColorField } from './TagColorField';
import { TagDisplayField } from './TagDisplayField';
import { TagMembersSection } from './TagMembersSection';

// -- Hook Imports --
import { useCommitOnUnmount } from '@/hooks/useCommitOnUnmount';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { TagRecord } from '@/lib/tags/tagRecords';
import type { UpdateTagChanges } from '@/lib/tags/tagRepository';

interface TagEditorProps {
   tag: TagRecord;
   /** The hub's Back cluster, folded into the editor's own header bar. */
   headerLeft: ReactNode;
   /** Persists a field change on the edited tag. */
   onChange: (changes: UpdateTagChanges) => void;
}

/*
 * The tag editor body: name, fallback icon, an optional image that supersedes the icon in display, a "when to
 * use" description, and an optional accent color. Icon / image / color commit immediately; the two text buffers
 * commit on blur and on unmount (leaving the section fires no blur), so one edit session is one write. Keyed by
 * tag id upstream, so it re-mounts per tag and never carries a stale buffer across a switch.
 */
export function TagEditor({ tag, headerLeft, onChange }: TagEditorProps) {
   const { t } = useTranslation();

   const [name, setName] = useState(tag.name);
   const [description, setDescription] = useState(tag.description);

   // Commit a trimmed, changed name; an empty name reverts to the stored one rather than saving blank.
   const commitName = () => {
      const trimmed = name.trim();
      if (trimmed && trimmed !== tag.name) onChange({ name: trimmed });
      else if (!trimmed) setName(tag.name);
   };
   const commitDescription = () => {
      if (description !== tag.description) onChange({ description });
   };
   useCommitOnUnmount(commitName);
   useCommitOnUnmount(commitDescription);

   return (
      <div className="flex h-full min-h-0 flex-col">
         {/* Opaque, non-scrolling header carrying the hub's Back affordance; the body scrolls beneath it. */}
         <div className="flex shrink-0 items-center gap-3 border-b border-border bg-background px-4 py-2">
            {headerLeft}
         </div>

         <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
            {/* Name */}
            <label className="flex flex-col gap-1.5">
               <span className="text-xs font-medium text-muted-foreground">{t('Common.name')}</span>
               <Input
                  value={name}
                  placeholder={t('SettingsDialog.tags.namePlaceholder')}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={commitName}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
               />
            </label>

            {/* Icon: the fallback glyph, shown whenever the tag has no image. */}
            <div className="flex flex-col gap-1.5">
               <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.icon')}</span>
               <IconPicker value={tag.icon} onPick={(icon) => onChange({ icon })} />
            </div>

            {/* Optional image: supersedes the icon in display. A preview + upload/change, plus remove when set. */}
            <div className="flex flex-col gap-1.5">
               <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.image')}</span>
               <div className="flex items-center gap-3">
                  <TagGlyph tag={tag} className="h-12 w-12" />
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                     <ImageUploadControl
                        assetId={tag.imageAssetHash ?? ''}
                        onUploaded={(assetId) => onChange({ imageAssetHash: assetId })}
                     />
                     {tag.imageAssetHash && (
                        <button
                           type="button"
                           onClick={() => onChange({ imageAssetHash: null })}
                           className="flex items-center gap-1 self-start text-xs text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                        >
                           <X className="h-3.5 w-3.5" />{t('SettingsDialog.tags.removeImage')}
                        </button>
                     )}
                  </div>
               </div>
            </div>

            {/* Description */}
            <label className="flex flex-col gap-1.5">
               <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.descriptionLabel')}</span>
               <Textarea
                  value={description}
                  placeholder={t('SettingsDialog.tags.descriptionPlaceholder')}
                  onChange={(event) => setDescription(event.target.value)}
                  onBlur={commitDescription}
                  rows={3}
                  className="resize-none"
               />
            </label>

            {/* Optional accent color */}
            <div className="flex flex-col gap-1.5">
               <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.color')}</span>
               <TagColorField value={tag.color} onChange={(color) => onChange({ color })} />
            </div>

            {/* Display mode: how the tag shows on an element, picked from live previews. */}
            <div className="flex flex-col gap-1.5">
               <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.display')}</span>
               <TagDisplayField tag={tag} onChange={(display) => onChange({ display })} />
            </div>

            {/* Members: the drawer items carrying this tag, editable from the tag's side. */}
            <TagMembersSection tagId={tag.id} />
         </div>
      </div>
   );
}
