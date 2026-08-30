// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

// -- Icon Imports --
import { Image as ImageIcon, Shapes, X } from 'lucide-react';

// -- Component Imports --
import { IconPicker } from '@/components/molecules/IconPicker';
import { ImageUploadControl } from '@/components/molecules/ImageUploadControl';
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';
import { TagColorField } from './TagColorField';
import { TagEditorSection } from './TagEditorSection';

// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';
import type { UpdateTagChanges } from '@/lib/tags/tagRepository';

type AppearanceMode = 'icon' | 'image';

/*
 * The tag's visual identity in one section: a big mark preview, a segmented Icon | Image toggle, the matching
 * control, and the accent color. The toggle only chooses which control is shown; in display an image always
 * supersedes the icon, so the toggle defaults to Image when one is set. Clearing the image falls back to the
 * icon. Every pick commits immediately through `onChange`.
 */
export function TagAppearanceField({ tag, onChange }: { tag: TagRecord; onChange: (changes: UpdateTagChanges) => void }) {
   const { t } = useTranslation();
   const [mode, setMode] = useState<AppearanceMode>(tag.imageAssetHash ? 'image' : 'icon');

   // The preview reflects the toggle: the Icon tab shows the icon even when an image is stored, so the choice
   // being edited is what's seen.
   const previewTag = mode === 'icon' ? { ...tag, imageAssetHash: null } : tag;
   const showImagePlaceholder = mode === 'image' && !tag.imageAssetHash;

   return (
      <TagEditorSection title={t('SettingsDialog.tags.appearance')}>
         <div className="flex items-start gap-4">
            {showImagePlaceholder ? (
               <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
                  <ImageIcon className="h-6 w-6" />
               </div>
            ) : (
               <TagGlyph tag={previewTag} className="h-16 w-16 shrink-0" />
            )}

            <div className="flex min-w-0 flex-1 flex-col gap-3">
               <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  value={mode}
                  onValueChange={(value) => { if (value) setMode(value as AppearanceMode); }}
                  className="w-full"
               >
                  <ToggleGroupItem value="icon" aria-label={t('SettingsDialog.tags.icon')}>
                     <Shapes className="h-4 w-4" />{t('SettingsDialog.tags.icon')}
                  </ToggleGroupItem>
                  <ToggleGroupItem value="image" aria-label={t('SettingsDialog.tags.image')}>
                     <ImageIcon className="h-4 w-4" />{t('SettingsDialog.tags.image')}
                  </ToggleGroupItem>
               </ToggleGroup>

               {mode === 'image' && (
                  <div className="flex flex-col gap-1.5">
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
               )}
            </div>
         </div>

         {mode === 'icon' && <IconPicker value={tag.icon} onPick={(icon) => onChange({ icon })} />}

         {/* Accent color: tints the icon and fills the chip. */}
         <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.color')}</span>
            <TagColorField value={tag.color} onChange={(color) => onChange({ color })} />
         </div>
      </TagEditorSection>
   );
}
