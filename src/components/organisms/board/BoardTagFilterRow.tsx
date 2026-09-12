// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Eye, EyeOff } from 'lucide-react';

// -- Component Imports --
import { TagGlyph } from '@/components/molecules/tags/TagGlyph';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * One tag-filter row: the tag's glyph + name + an eye toggle that fades or removes the items carrying it. A
 * hover "only" button spotlights the tag (hides every other in-use tag); Alt-clicking the eye does the same.
 * Hidden reads as the row faded.
 */

interface BoardTagFilterRowProps {
   tag: TagRecord;
   hidden: boolean;
   onToggle: () => void;
   onSolo: () => void;
}

export function BoardTagFilterRow({ tag, hidden, onToggle, onSolo }: BoardTagFilterRowProps) {
   const { t } = useTranslation();
   const label = tag.name ?? '';

   const handleEyeClick = (event: ReactMouseEvent) => {
      if (event.altKey) onSolo();
      else onToggle();
   };

   return (
      <li className={cn('group flex items-center gap-2 rounded-md px-1.5 py-1', hidden && 'opacity-50')}>
         <TagGlyph tag={tag} className="h-[18px] w-[18px]" />
         <span className="flex-1 truncate text-sm text-foreground">{label}</span>
         <button
            type="button"
            onClick={onSolo}
            title={t('BoardView.tagFilter.tagSolo')}
            aria-label={t('BoardView.tagFilter.tagSoloAria', { name: label })}
            className="text-xs text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
         >
            {t('BoardView.tagFilter.tagSolo')}
         </button>
         <button
            type="button"
            onClick={handleEyeClick}
            title={hidden ? t('BoardView.tagFilter.tagShow', { name: label }) : t('BoardView.tagFilter.tagHide', { name: label })}
            aria-label={hidden ? t('BoardView.tagFilter.tagShow', { name: label }) : t('BoardView.tagFilter.tagHide', { name: label })}
            className="text-muted-foreground hover:text-foreground"
         >
            {hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
         </button>
      </li>
   );
}
