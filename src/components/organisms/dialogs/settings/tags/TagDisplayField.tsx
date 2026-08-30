// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { TagChip } from '@/components/molecules/tags/TagChip';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { TagRecord, TagDisplayMode } from '@/lib/tags/tagRecords';

/** The modes, and the i18n key naming each. */
const MODES: { mode: TagDisplayMode; labelKey: string }[] = [
   { mode: 'full', labelKey: 'SettingsDialog.tags.displayModeFull' },
   { mode: 'label', labelKey: 'SettingsDialog.tags.displayModeLabel' },
   { mode: 'icon', labelKey: 'SettingsDialog.tags.displayModeIcon' },
];

/*
 * The per-tag display-mode picker: each option is a live `TagChip` of the tag rendered in that mode, so the user
 * picks by the real look. The current mode reads as selected; clicking one commits it.
 */
export function TagDisplayField({ tag, onChange }: { tag: TagRecord; onChange: (mode: TagDisplayMode) => void }) {
   const { t } = useTranslation();

   return (
      <div role="radiogroup" className="flex flex-wrap gap-2">
         {MODES.map(({ mode, labelKey }) => {
            const selected = tag.display === mode;
            return (
               <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange(mode)}
                  className={cn(
                     'flex flex-col items-center gap-1.5 rounded-md border px-3 py-2 cursor-pointer transition-colors',
                     selected ? 'border-primary bg-muted ring-1 ring-primary' : 'border-border hover:bg-muted',
                  )}
               >
                  <TagChip tag={{ ...tag, display: mode }} />
                  <span className="text-[11px] text-muted-foreground">{t(labelKey)}</span>
               </button>
            );
         })}
      </div>
   );
}
