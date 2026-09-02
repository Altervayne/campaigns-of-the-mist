// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST, MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { SnapKind } from '@/lib/maps/mapSnap';

/*
 * The snap marker: a high-contrast casing/core glyph over the imagery at the point a drawing gesture snapped to,
 * projected from world to screen so it pins to the target at any zoom. A computed crossing reads as a ringed x;
 * an exact point (endpoint / center / vertex / pin) reads as a ringed diamond. A tiny frosted label names the
 * target kind. Screen-space and inert; the gesture hooks publish the caught target to the store.
 */

/** The static label for each snap kind (kept literal so the i18n check verifies every key). */
function snapLabel(t: (key: string) => string, kind: SnapKind): string {
   switch (kind) {
      case 'intersection':
         return t('MapView.snap.intersection');
      case 'endpoint':
         return t('MapView.snap.endpoint');
      case 'center':
         return t('MapView.snap.center');
      case 'vertex':
         return t('MapView.snap.vertex');
      case 'poi':
         return t('MapView.snap.poi');
   }
}

export function MapSnapIndicator({ viewport }: { viewport: Viewport }) {
   const { t } = useTranslation();
   const snap = useMapStore((state) => state.snapIndicator);
   if (!snap) return null;

   const x = viewport.x + snap.x * viewport.zoom;
   const y = viewport.y + snap.y * viewport.zoom;
   const isCrossing = snap.kind === 'intersection';
   // The x-glyph arms and the diamond outline, drawn once as a casing then again as the core over it.
   const cross = `M ${x - 4} ${y - 4} L ${x + 4} ${y + 4} M ${x - 4} ${y + 4} L ${x + 4} ${y - 4}`;
   const diamond = `M ${x} ${y - 6} L ${x + 6} ${y} L ${x} ${y + 6} L ${x - 6} ${y} Z`;

   return (
      <div className="pointer-events-none absolute inset-0 z-30" aria-hidden>
         <svg className="absolute inset-0 h-full w-full overflow-visible">
            {isCrossing ? (
               <>
                  <circle cx={x} cy={y} r={7} fill="none" stroke={MAP_OVERLAY_CASING} strokeWidth={3.5} />
                  <circle cx={x} cy={y} r={7} fill="none" stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} />
                  <path d={cross} stroke={MAP_OVERLAY_CASING} strokeWidth={3.5} strokeLinecap="round" />
                  <path d={cross} stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} strokeLinecap="round" />
               </>
            ) : (
               <>
                  <path d={diamond} fill="none" stroke={MAP_OVERLAY_CASING} strokeWidth={3.5} strokeLinejoin="round" />
                  <path d={diamond} fill="none" stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} strokeLinejoin="round" />
               </>
            )}
         </svg>
         <span className={cn('absolute -translate-y-full rounded px-1 py-0.5 text-[10px] text-foreground', MAP_FROST)} style={{ left: x + 11, top: y - 9 }}>
            {snapLabel(t, snap.kind)}
         </span>
      </div>
   );
}
