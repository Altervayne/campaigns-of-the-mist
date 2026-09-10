// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Scroller } from '@/components/ui/Scroller';

// -- Component Imports --
import { TagPreviewHeader } from './TagPreviewHeader';
import { TagEditorSection } from './TagEditorSection';
import { TagAppearanceField } from './TagAppearanceField';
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
 * The tag editor body: a live chip preview atop sectioned fields — Identity (name + when-to-use), Appearance
 * (a merged icon/image mark plus accent color), Behavior (display mode), and Members. An image supersedes the
 * icon in display. Icon / image / color / display commit immediately; the two text buffers commit on blur and
 * on unmount (leaving the section fires no blur), so one edit session is one write. Keyed by tag id upstream,
 * so it re-mounts per tag and never carries a stale buffer across a switch.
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

   // The preview mirrors the live name buffer; every other field already commits immediately, so `tag` is current.
   const previewTag = { ...tag, name: name.trim() || tag.name };

   return (
      <div className="flex h-full min-h-0 flex-col">
         {/* Opaque, non-scrolling header carrying the hub's Back affordance; the body scrolls beneath it. */}
         <div className="flex shrink-0 items-center gap-3 border-b border-border bg-background px-4 py-2">
            {headerLeft}
         </div>

         <Scroller className="min-h-0 flex-1" viewportClassName="p-4">
            <div className="flex flex-col gap-4">
            <TagPreviewHeader tag={previewTag} />

            {/* Identity: the tag's name and its when-to-use guidance. */}
            <TagEditorSection title={t('SettingsDialog.tags.identity')}>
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
            </TagEditorSection>

            {/* Appearance: the merged icon/image mark and the accent color. */}
            <TagAppearanceField tag={tag} onChange={onChange} />

            {/* Behavior: how the tag shows on an element, picked from live previews. */}
            <TagEditorSection title={t('SettingsDialog.tags.behavior')}>
               <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.display')}</span>
                  <TagDisplayField tag={tag} onChange={(display) => onChange({ display })} />
               </div>
            </TagEditorSection>

            {/* Members: the drawer items carrying this tag, editable from the tag's side. Carries its own
                header (live count + add), so the card frame stays title-less. */}
            <TagEditorSection>
               <TagMembersSection tagId={tag.id} />
            </TagEditorSection>
            </div>
         </Scroller>
      </div>
   );
}
