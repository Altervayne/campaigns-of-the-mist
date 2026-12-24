// -- React Imports --
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

// -- Utils Imports --
import { pushRecentColor, readRecentColors } from '@/lib/recentColors';
import { resolvePinStyle } from '@/lib/board/pinStyles';

// -- Component Imports --
import { ColorPickerPopover } from '@/components/molecules/color/ColorPickerPopover';
import { BoardPinGlyph } from './BoardPinGlyph';
import { PinStylePicker } from './PinStylePicker';

// -- Type Imports --
import type { BoardItemContent, PinBoardContent, PinStyle } from '@/lib/types/board';

/*
 * A corkboard pin: a small freestanding dot whose main job is to anchor connections (pin a
 * point in empty space, then fan lines to it). Its glyph is one of a selectable style set (the
 * classic glossy ball by default); style + color are picked from the selection toolbar. The
 * round/borderless chrome is handled by the box, which special-cases the pin kind. Connections
 * clip to the glyph's true outline, so a line meets the visible edge of any shape (see
 * BoardConnectionsLayer).
 */

/** Vivid corkboard colors; a pick from here is curated, so it never joins recents. */
const PIN_PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#0f172a'] as const;

interface PinItemProps {
   content: PinBoardContent;
   isSelected: boolean;
   /** The selection toolbar's action slot; the style + color controls portal here. */
   toolbarSlot: HTMLElement | null;
   onContentChange: (content: BoardItemContent) => void;
}

export function PinItem({ content, isSelected, toolbarSlot, onContentChange }: PinItemProps) {
   // The in-progress color while the picker is open, so the dot previews live before the
   // single undoable commit on close.
   const [pending, setPending] = useState<string | null>(null);
   const color = pending ?? content.color;
   const style = resolvePinStyle(content.style);

   // The commit reads from refs, so it is correct from any close path (swatch / outside /
   // Escape) and from the deselect effect, unaffected by stale closures.
   const pendingRef = useRef<string | null>(null);
   const contentRef = useRef(content);
   useEffect(() => { contentRef.current = content; });

   const commitPendingColor = useCallback(() => {
      const next = pendingRef.current;
      if (next === null) return;
      if (next !== contentRef.current.color) {
         onContentChange({ kind: 'pin', color: next, style: contentRef.current.style });
         // Only colors from the full picker (not a curated vivid) join the shared recents.
         if (!(PIN_PALETTE as readonly string[]).includes(next)) pushRecentColor(next);
      }
      pendingRef.current = null;
      setPending(null);
   }, [onContentChange]);

   // A style pick is a single discrete choice: commit it at once (with the committed color) as one
   // undoable command. No pending/preview machinery, unlike color (whose picker drag emits a stream).
   const commitStyle = useCallback((next: PinStyle) => {
      onContentChange({ kind: 'pin', color: contentRef.current.color, style: next });
   }, [onContentChange]);

   // Commit a pending color if the pin is deselected (its control unmounts) before the
   // popover's own dismiss fires.
   useEffect(() => {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- commit (and clear) a pending color after the deselect render
      if (!isSelected) commitPendingColor();
   }, [isSelected, commitPendingColor]);

   return (
      <div className="h-full w-full">
         <BoardPinGlyph style={style} color={color} />

         {isSelected && toolbarSlot && createPortal(
            <>
               {/* Style left of color: pick the shape first, then its color. */}
               <PinStylePicker value={style} color={content.color} onPick={commitStyle} />
               <PinColorControl
                  activeColor={content.color}
                  onPreview={(picked) => { pendingRef.current = picked ?? PIN_PALETTE[0]; setPending(pendingRef.current); }}
                  onCommit={commitPendingColor}
               />
            </>,
            toolbarSlot,
         )}
      </div>
   );
}

/**
 * The pin color control in the selection toolbar: a swatch button opening the shared
 * (portaled) color popover. Picking previews live; any close commits the single undoable
 * change. A pin always has a color, so there is no remove.
 */
function PinColorControl({ activeColor, onPreview, onCommit }: { activeColor: string; onPreview: (color: string | undefined) => void; onCommit: () => void }) {
   const { t } = useTranslation();
   const [open, setOpen] = useState(false);

   return (
      <ColorPickerPopover
         open={open}
         onOpenChange={(next) => { if (!next) onCommit(); setOpen(next); }}
         activeColor={activeColor}
         palette={PIN_PALETTE}
         recent={readRecentColors()}
         recentLabel={t('BoardView.recentColors')}
         onApply={onPreview}
         trigger={
            <button
               type="button"
               title={t('BoardView.pinColor')}
               aria-label={t('BoardView.pinColor')}
               onPointerDown={(event) => event.stopPropagation()}
               className="h-6 w-6 cursor-pointer rounded-sm border border-border"
               style={{ backgroundColor: activeColor }}
            />
         }
      />
   );
}
