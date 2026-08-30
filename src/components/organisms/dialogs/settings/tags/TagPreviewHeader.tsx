// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { TagChip } from '@/components/molecules/tags/TagChip';

// -- Type Imports --
import type { TagChipTag } from '@/components/molecules/tags/TagChip';

/*
 * The editor's centerpiece: a prominent live preview of the tag chip exactly as it renders on an element,
 * reflecting the current name, mark, color, and display mode. The chip is scaled up for presence; text and
 * vector marks scale cleanly, so the enlargement stays crisp.
 */
export function TagPreviewHeader({ tag }: { tag: TagChipTag }) {
   const { t } = useTranslation();

   return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-border/60 bg-muted/40 px-4 py-7">
         <div className="scale-[1.6]">
            <TagChip tag={tag} />
         </div>
         <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-muted-foreground">
            {t('SettingsDialog.tags.preview')}
         </span>
      </div>
   );
}
