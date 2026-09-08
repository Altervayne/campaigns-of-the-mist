// -- React Imports --
import type { ReactNode } from 'react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { PinStyle } from '@/lib/types/board';

/*
 * The shared board-pin glyph: one renderer for the live pin, the style picker cells, and the trigger
 * swatch, so they can never drift. `ball` is the classic glossy CSS dome, lifted verbatim so existing
 * pins render identically; every other style is bespoke SVG in a 0..24 box, filled with the pin `color`
 * and edged with a darker shade of it (paint-order:stroke, so the outline sits outside the fill and the
 * shape reads as one solid form). Most styles sit their mass on the box centre; `marker` plants its tip
 * at box-bottom (12,24). The glyph fills its container; the caller sizes it.
 */

/** Shared id for the gloss radial gradient; duplicated across pin SVGs, identical defs resolve to one. */
const GLOSS_GRADIENT_ID = 'board-pin-gloss';

/** SVG inner geometry per style in a 0..24 box, filled with `color` and edged with a darker shade of it. */
function glyphGeometry(style: PinStyle, color: string): ReactNode {
   // A darker shade of the fill for the rim, matching the dome's dark lower edge; a light mix for inset facets.
   const edgeColor = `color-mix(in srgb, ${color} 62%, #000)`;
   const edge = { stroke: edgeColor, strokeWidth: 1, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const };
   // Soft upper-left sheen matching the ball: white peaking toward the top-left and fading to transparent.
   // The gradient is painted into a copy of the glyph's own shape (glossFill), so the sheen lives on the pin
   // surface and dissolves to 0 before reaching the edges, with no oval of its own. objectBoundingBox units
   // scale it to each shape; the def is identical and color-independent, so the shared id resolves cleanly.
   const glossDefs = (
      <defs>
         <radialGradient id={GLOSS_GRADIENT_ID} cx="0.33" cy="0.29" r="0.5">
            <stop offset="0%" stopColor="#fff" stopOpacity={0.6} />
            <stop offset="100%" stopColor="#fff" stopOpacity={0} />
         </radialGradient>
      </defs>
   );
   const glossFill = `url(#${GLOSS_GRADIENT_ID})`;

   switch (style) {
      case 'ball': // handled by the CSS dome below; kept exhaustive for the type
         return <circle cx={12} cy={12} r={9} fill={color} {...edge} />;
      case 'bullseye':
         return <>
            <circle cx={12} cy={12} r={9} fill={color} {...edge} />
            <circle cx={12} cy={12} r={5.4} fill={`color-mix(in srgb, ${color} 30%, #fff)`} />
            <circle cx={12} cy={12} r={2.2} fill={color} />
         </>;
      case 'rounded': {
         const box = { x: 3.5, y: 3.5, width: 17, height: 17, rx: 4.5 };
         return <>
            {glossDefs}
            <rect {...box} fill={color} {...edge} />
            <rect {...box} fill={glossFill} />
         </>;
      }
      case 'diamond':
         return <>
            <path d="M12 2.6 L21.4 12 L12 21.4 L2.6 12 Z" fill={color} {...edge} />
            <path d="M12 2.6 L21.4 12 L12 12 Z" fill="#fff" opacity={0.22} />
         </>;
      case 'hexagon': {
         const d = 'M12 2.5 L20.2 7.25 L20.2 16.75 L12 21.5 L3.8 16.75 L3.8 7.25 Z';
         return <>
            {glossDefs}
            <path d={d} fill={color} {...edge} />
            <path d={d} fill={glossFill} />
         </>;
      }
      case 'gem':
         return <>
            <path d="M6 4 H18 L21.5 9 L12 21.5 L2.5 9 Z" fill={color} {...edge} />
            <path d="M6 4 L9.5 9 H2.5 Z M18 4 L14.5 9 H21.5 Z M9.5 9 H14.5 L12 21.5 Z" fill="#fff" opacity={0.16} />
            <path d="M2.5 9 H21.5" stroke={edgeColor} strokeWidth={0.8} opacity={0.5} />
         </>;
      case 'star':
         return <path d="M12 2.3 L14.85 8.9 L21.9 9.6 L16.6 14.35 L18.1 21.3 L12 17.6 L5.9 21.3 L7.4 14.35 L2.1 9.6 L9.15 8.9 Z" fill={color} {...edge} />;
      case 'sparkle':
         return <path d="M12 1.8 C13 8 16 11 22.2 12 C16 13 13 16 12 22.2 C11 16 8 13 1.8 12 C8 11 11 8 12 1.8 Z" fill={color} {...edge} />;
      case 'heart': {
         const d = 'M12 20.5 C12 20.5 3 14.6 3 8.9 C3 5.9 5.3 3.9 7.9 3.9 C9.7 3.9 11.2 4.9 12 6.4 C12.8 4.9 14.3 3.9 16.1 3.9 C18.7 3.9 21 5.9 21 8.9 C21 14.6 12 20.5 12 20.5 Z';
         return <>
            {glossDefs}
            <path d={d} fill={color} {...edge} />
            <path d={d} fill={glossFill} />
         </>;
      }
      case 'rosette':
         return <>
            <g fill={color} {...edge}>
               <circle cx={12} cy={5.6} r={4} />
               <circle cx={12} cy={18.4} r={4} />
               <circle cx={5.6} cy={12} r={4} />
               <circle cx={18.4} cy={12} r={4} />
            </g>
            <circle cx={12} cy={12} r={3.4} fill={`color-mix(in srgb, ${color} 40%, #fff)`} />
         </>;
      case 'shield':
         return <>
            <path d="M12 2.6 L20 5.2 V11 C20 16.4 16.2 19.8 12 21.4 C7.8 19.8 4 16.4 4 11 V5.2 Z" fill={color} {...edge} />
            <path d="M12 2.6 L20 5.2 V11 C20 13 19.5 14.7 18.7 16 L12 12 Z" fill="#fff" opacity={0.15} />
         </>;
      case 'crosshair':
         return <>
            <circle cx={12} cy={12} r={7.4} fill="none" stroke={color} strokeWidth={2.4} />
            <g stroke={color} strokeWidth={2.4} strokeLinecap="round">
               <path d="M12 1.6 V5.2" />
               <path d="M12 18.8 V22.4" />
               <path d="M1.6 12 H5.2" />
               <path d="M18.8 12 H22.4" />
            </g>
            <circle cx={12} cy={12} r={1.8} fill={color} />
         </>;
      case 'marker': // teardrop with its tip at box-bottom (12,24)
         return <>
            <path d="M12 24 C9.4 18.2 4.6 13.6 4.6 9 A7.4 7.4 0 1 1 19.4 9 C19.4 13.6 14.6 18.2 12 24 Z" fill={color} {...edge} />
            <circle cx={12} cy={9} r={2.8} fill={`color-mix(in srgb, ${color} 25%, #fff)`} />
         </>;
   }
}

interface BoardPinGlyphProps {
   style: PinStyle;
   color: string;
   className?: string;
}

/** Renders a pin's glyph, filling its container. The caller sizes the wrapper (the box, a picker cell). */
export function BoardPinGlyph({ style, color, className }: BoardPinGlyphProps) {
   if (style === 'ball') {
      // The classic domed dot: a highlight offset to the upper-left over the body color, with an outer
      // drop and inner-bottom shadow. Kept identical to the original so existing pins are unchanged.
      return (
         <div
            className={cn('h-full w-full rounded-full', className)}
            style={{
               background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 45%), ${color}`,
               boxShadow: '0 1px 2px rgba(0,0,0,0.4), inset 0 -1px 2px rgba(0,0,0,0.25)',
            }}
         />
      );
   }
   return (
      <svg
         viewBox="0 0 24 24"
         className={cn('block h-full w-full', className)}
         style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.4))' }}
         aria-hidden
      >
         {glyphGeometry(style, color)}
      </svg>
   );
}
