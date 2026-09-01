// -- Utils Imports --
import { cn } from '@/lib/utils';
import { resolvePortalIcon } from '@/lib/board/portalIcons';
import { readableTextColor } from '@/lib/color';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { QuickPinShapeKind } from '@/lib/types/map';

/*
 * The parametric quick-pin glyph: one of eight marker forms filled with the type's colour, with an
 * optional centred icon from the shared portal catalog. ONE renderer for the stamp markers, the legend
 * swatches, and the picker, so they can never drift. Drawn in a 24-unit box; the caller sizes it via
 * `size`. The shape is an SVG; the icon rides on top as an absolutely-positioned glyph, tinted for
 * contrast (the type's colour is content, not a theme token).
 */

/** SVG inner geometry per shape, in a 0..24 box centred at (12,12). `ring` is hollow; the rest are filled. */
function shapeGeometry(shape: QuickPinShapeKind, color: string): { fill: ReactNode; iconTopPct: number } {
   // paint-order:stroke draws the outline BEHIND the fill, so it sits entirely outside the edge - the shape
   // reads as one solid full form, not a fill with a border cut into it.
   const stroke = { stroke: 'white', strokeWidth: 2.5, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const };
   switch (shape) {
      case 'dot':
         return { fill: <circle cx={12} cy={12} r={9} fill={color} {...stroke} />, iconTopPct: 50 };
      case 'ring':
         return { fill: <circle cx={12} cy={12} r={8.5} fill="none" stroke={color} strokeWidth={4} />, iconTopPct: 50 };
      case 'teardrop':
         return { fill: <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12C1.5 20 12 23 12 23C12 23 22.5 20 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z" fill={color} {...stroke} />, iconTopPct: 43 };
      case 'square':
         return { fill: <rect x={3.5} y={3.5} width={17} height={17} rx={3} fill={color} {...stroke} />, iconTopPct: 50 };
      case 'diamond':
         return { fill: <path d="M12 2L22 12L12 22L2 12Z" fill={color} {...stroke} />, iconTopPct: 50 };
      case 'triangle':
         return { fill: <path d="M12 2.5L21.5 20.5L2.5 20.5Z" fill={color} {...stroke} />, iconTopPct: 58 };
      case 'star':
         return { fill: <path d="M12 1.8L14.9 9.1L22.7 9.5L16.6 14.3L18.7 21.8L12 17.5L5.3 21.8L7.4 14.3L1.3 9.5L9.1 9.1Z" fill={color} {...stroke} />, iconTopPct: 47 };
      case 'banner':
         return { fill: <path d="M4.5 2.5H19.5V21L12 16.5L4.5 21Z" fill={color} {...stroke} />, iconTopPct: 42 };
   }
}

interface QuickPinShapeProps {
   shape: QuickPinShapeKind;
   color: string;
   icon?: string;
   /** Box size in px. */
   size: number;
   className?: string;
}

export function QuickPinShape({ shape, color, icon, size, className }: QuickPinShapeProps) {
   const { fill, iconTopPct } = shapeGeometry(shape, color);
   // A hollow ring shows the icon in the type colour; a filled shape flips the icon to a readable contrast.
   const iconColor = shape === 'ring' ? color : readableTextColor(color);
   const Icon = icon ? resolvePortalIcon(icon) : null;

   return (
      <span className={cn('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
         <svg viewBox="0 0 24 24" width={size} height={size} className="block drop-shadow-sm" aria-hidden>
            {fill}
         </svg>
         {Icon ? (
            <span className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ top: `${iconTopPct}%`, width: size * 0.5, height: size * 0.5 }}>
               {/* Dynamically resolved icon (static-components is a false positive). */}
               {/* eslint-disable-next-line react-hooks/static-components */}
               <Icon className="h-full w-full" style={{ color: iconColor }} />
            </span>
         ) : null}
      </span>
   );
}
