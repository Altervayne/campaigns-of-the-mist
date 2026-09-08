// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Component Imports --
import { BoardPinGlyph } from './BoardPinGlyph';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { PIN_STYLES } from '@/lib/board/pinStyles';

// -- Type Imports --
import type { PinStyle } from '@/lib/types/board';

/*
 * The pin style control in the selection toolbar: a trigger swatch (the current glyph in the current
 * color) opening a portaled popover grid of every style. A pick is a single discrete choice, committed
 * immediately, so there is no pending/preview machinery. Mirrors the map ShapePicker grid and the color
 * popover's Radix shell (modal + stopPropagation) so a portaled press never bubbles to the canvas.
 */

/** The full i18n key for a style's display name, e.g. `BoardView.pinStyleMarker`. */
function styleNameKey(style: PinStyle): string {
   return `BoardView.pinStyle${style.charAt(0).toUpperCase()}${style.slice(1)}`;
}

interface PinStylePickerProps {
   value: PinStyle;
   color: string;
   onPick: (style: PinStyle) => void;
}

export function PinStylePicker({ value, color, onPick }: PinStylePickerProps) {
   const { t } = useTranslation();
   const [open, setOpen] = useState(false);

   return (
      <Popover open={open} modal onOpenChange={setOpen}>
         <PopoverTrigger asChild>
            <button
               type="button"
               title={t('BoardView.pinStyle')}
               aria-label={t('BoardView.pinStyle')}
               onPointerDown={(event) => event.stopPropagation()}
               className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-border"
            >
               <span className="block h-4 w-4">
                  <BoardPinGlyph style={value} color={color} />
               </span>
            </button>
         </PopoverTrigger>
         <PopoverContent
            align="center"
            sideOffset={6}
            // Same board-portal guard as the color popover: stop the press at the popover so it never
            // bubbles the React tree to the canvas and arms an element move / deselect.
            onPointerDown={(event) => event.stopPropagation()}
            className="w-auto p-1.5"
         >
            <div className="grid grid-cols-5 gap-1">
               {PIN_STYLES.map((style) => (
                  <button
                     key={style}
                     type="button"
                     aria-pressed={value === style}
                     title={t(styleNameKey(style))}
                     aria-label={t(styleNameKey(style))}
                     onClick={() => { onPick(style); setOpen(false); }}
                     className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        value === style ? 'border-ring bg-accent' : 'border-border hover:bg-accent',
                     )}
                  >
                     <span className="block h-5 w-5">
                        <BoardPinGlyph style={style} color={color} />
                     </span>
                  </button>
               ))}
            </div>
         </PopoverContent>
      </Popover>
   );
}
