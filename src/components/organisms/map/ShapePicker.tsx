// -- Component Imports --
import { QuickPinShape } from './QuickPinShape';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { QuickPinShapeKind } from '@/lib/types/map';

/*
 * A compact grid to choose a quick-pin's marker form. Each cell previews the shape in the type's current
 * colour (via the shared {@link QuickPinShape}) so the choice reads as it will on the map. Presentational:
 * the parent editor owns the pending value.
 */

const SHAPES: QuickPinShapeKind[] = ['dot', 'ring', 'teardrop', 'square', 'diamond', 'triangle', 'star', 'banner'];

interface ShapePickerProps {
   value: QuickPinShapeKind;
   color: string;
   onPick: (shape: QuickPinShapeKind) => void;
}

export function ShapePicker({ value, color, onPick }: ShapePickerProps) {
   return (
      <div className="grid grid-cols-8 gap-1">
         {SHAPES.map((shape) => (
            <button
               key={shape}
               type="button"
               onClick={() => onPick(shape)}
               aria-pressed={value === shape}
               className={cn(
                  'flex h-8 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  value === shape ? 'border-ring bg-accent' : 'border-border hover:bg-accent',
               )}
            >
               <QuickPinShape shape={shape} color={color} size={18} />
            </button>
         ))}
      </div>
   );
}
