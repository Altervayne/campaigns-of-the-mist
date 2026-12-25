// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { NoteMarkdown } from '@/components/molecules/NoteMarkdown';
import { Scroller } from '@/components/ui/Scroller';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { RefObject } from 'react';
import type { MentionSegment } from '@/lib/challenge/parseMentions';

/**
 * Editing -> edit the page's raw Markdown; otherwise -> render it (inheriting the theme color). The rendered
 * block is pointer-transparent, so a body click falls through to select (then edit). Both branches render
 * here: mounting the textarea alone would unmount it on the editing->false edge, so its flush and the
 * buffer's falling-edge flush would both fire and split one edit into two commands. Both branches read the
 * BUFFER, so leaving editing shows the just-typed text immediately.
 */
export function JournalPageBody({
   isEditing,
   touch = false,
   clipAtRest = false,
   pageId,
   paddingBottom,
   text,
   pageAreaRef,
   onTextChange,
   onCommit,
   onRequestSelect,
   onMentionClick,
}: {
   isEditing: boolean;
   /** Mobile reader: the editor grows to 16px (no iOS focus-zoom). */
   touch?: boolean;
   /** Clips the resting page instead of scrolling it, for the board, where the wheel zooms. */
   clipAtRest?: boolean;
   /** The page on screen: turning to another one starts it at its top. */
   pageId: string;
   /** Extra bottom padding on the scroll surface so the last line / caret can clear a floating control that rests over it. */
   paddingBottom?: string;
   /** The live buffer. Rendered by BOTH branches, unlike the title bar's resting branch. */
   text: string;
   pageAreaRef: RefObject<HTMLTextAreaElement | null>;
   onTextChange: (value: string) => void;
   onCommit: () => void;
   onRequestSelect: () => void;
   onMentionClick: (segment: MentionSegment) => void;
}) {
   const { t } = useTranslation();
   const style = paddingBottom ? { paddingBottom } : undefined;
   const body = text.trim() ? <NoteMarkdown content={text} onMentionClick={onMentionClick} /> : null;

   if (isEditing) {
      return (
         <textarea
            ref={pageAreaRef}
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            onFocus={onRequestSelect}
            onBlur={onCommit}
            onPointerDown={(event) => event.stopPropagation()}
            placeholder={t('BoardView.journalPlaceholder')}
            style={style}
            // Editing -> the board's wheel listener skips this so the wheel scrolls the page, not zoom.
            data-board-wheel-scroll
            className={cn('min-h-0 flex-1 resize-none border-0 bg-transparent p-2 leading-snug outline-none placeholder:text-muted-foreground/50 cursor-text', touch ? 'text-base' : 'text-sm')}
         />
      );
   }

   if (clipAtRest) {
      return (
         <div style={style} className="min-h-0 flex-1 overflow-hidden p-2">
            {body}
         </div>
      );
   }

   return (
      <Scroller key={pageId} paper className="min-h-0 flex-1" viewportClassName="p-2" style={style}>
         {body}
      </Scroller>
   );
}
