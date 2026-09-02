// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Hook Imports --
import { useMapRegionTransformDrag } from './useMapRegionTransformDrag';

// -- Geometry Imports --
import { boxCornersWorld, regionOrientedBox, scaleHandleAnchorsWorld, type ScaleHandleId } from '@/lib/maps/regionTransform';
import { rotateVec } from '@/lib/geometry/vector';
import { HANDLE_GRIP_PX, ROTATE_KNOB_PX, ROTATE_STALK_PX } from '@/lib/drawing/strokeHandles';

// -- Chrome Imports --
import { MAP_OVERLAY_CASING, MAP_OVERLAY_CORE } from './mapChrome';

// -- Type Imports --
import type { Viewport } from '@/lib/types/board';
import type { MapRegion } from '@/lib/types/map';

/*
 * The selected region's transform gizmo: a screen-space overlay (projected from the region's world oriented box,
 * so the grips stay a constant grab size at any zoom) drawn ABOVE the region body. Eight scale grips (4 corners
 * + 4 edge midpoints) resize about the opposite side; a rotate knob on a stalk above the top-center turns the
 * region about its center. Grips are high-contrast casing/core over arbitrary imagery (the map overlay exception,
 * not chrome tokens). Only the grip/knob hit targets take pointer events, so a press on the box interior falls
 * through to the region body (move) and empty space to the surface (deselect). Shown only for a selected region
 * in the select tool.
 */

/** On-screen radius of the transparent hit target around each grip / the rotate knob (comfortable grab). */
const GRIP_HIT_PX = 12;
const KNOB_HIT_PX = 14;

/** Screen cursor per scale grip (at rest; rotation is not reflected in the cursor). */
const GRIP_CURSOR: Record<ScaleHandleId, string> = {
   nw: 'nwse-resize',
   se: 'nwse-resize',
   ne: 'nesw-resize',
   sw: 'nesw-resize',
   n: 'ns-resize',
   s: 'ns-resize',
   e: 'ew-resize',
   w: 'ew-resize',
};

const SCALE_HANDLES: ScaleHandleId[] = ['nw', 'ne', 'se', 'sw', 'n', 'e', 's', 'w'];

interface MapRegionGizmoProps {
   region: MapRegion;
   viewport: Viewport;
   /** The surface rect (screen coords); its origin maps a client pointer back into world space. */
   clipRect: { left: number; top: number };
}

export function MapRegionGizmo({ region, viewport, clipRect }: MapRegionGizmoProps) {
   const { t } = useTranslation();
   // Client -> world (level-0), undoing the surface offset and the camera transform, for the drag math.
   const clientToWorld = (clientX: number, clientY: number) => ({
      x: (clientX - clipRect.left - viewport.x) / viewport.zoom,
      y: (clientY - clipRect.top - viewport.y) / viewport.zoom,
   });
   const onHandlePointerDown = useMapRegionTransformDrag(region, clientToWorld);

   const box = regionOrientedBox(region);
   // World -> screen (SVG-local, since the overlay is absolute inset-0 over the surface).
   const toScreen = (p: { x: number; y: number }) => ({ x: viewport.x + p.x * viewport.zoom, y: viewport.y + p.y * viewport.zoom });

   const corners = boxCornersWorld(box).map(toScreen);
   const outline = corners.map((p) => `${p.x},${p.y}`).join(' ');
   const anchors = scaleHandleAnchorsWorld(box);

   // The rotate knob sits a constant screen distance above the top-center, along the box's own up direction.
   const topMid = toScreen(anchors.n);
   const up = rotateVec({ x: 0, y: -1 }, box.rotation);
   const knob = { x: topMid.x + up.x * ROTATE_STALK_PX, y: topMid.y + up.y * ROTATE_STALK_PX };

   const grip = HANDLE_GRIP_PX;
   const knobR = ROTATE_KNOB_PX / 2;

   return (
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
         {/* Box outline: a white casing under a gold core so it reads over any imagery. */}
         <polygon points={outline} fill="none" stroke={MAP_OVERLAY_CASING} strokeWidth={3} />
         <polygon points={outline} fill="none" stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} strokeDasharray="5 4" />

         {/* Rotate stalk + knob. */}
         <line x1={topMid.x} y1={topMid.y} x2={knob.x} y2={knob.y} stroke={MAP_OVERLAY_CASING} strokeWidth={3} />
         <line x1={topMid.x} y1={topMid.y} x2={knob.x} y2={knob.y} stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} />
         <g style={{ pointerEvents: 'all', cursor: 'grab' }} onPointerDown={(event) => onHandlePointerDown('rotate', event)} aria-label={t('MapView.region.gizmo.rotate')}>
            <title>{t('MapView.region.gizmo.rotate')}</title>
            <circle cx={knob.x} cy={knob.y} r={KNOB_HIT_PX} fill="transparent" />
            <circle cx={knob.x} cy={knob.y} r={knobR} fill={MAP_OVERLAY_CASING} stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} pointerEvents="none" />
         </g>

         {/* Scale grips: corners then edge midpoints. */}
         {SCALE_HANDLES.map((handle) => {
            const p = toScreen(anchors[handle]);
            return (
               <g
                  key={handle}
                  style={{ pointerEvents: 'all', cursor: GRIP_CURSOR[handle] }}
                  onPointerDown={(event) => onHandlePointerDown(handle, event)}
                  aria-label={t('MapView.region.gizmo.scale')}
               >
                  <title>{t('MapView.region.gizmo.scale')}</title>
                  <rect x={p.x - GRIP_HIT_PX} y={p.y - GRIP_HIT_PX} width={GRIP_HIT_PX * 2} height={GRIP_HIT_PX * 2} fill="transparent" />
                  <rect x={p.x - grip / 2} y={p.y - grip / 2} width={grip} height={grip} fill={MAP_OVERLAY_CASING} stroke={MAP_OVERLAY_CORE} strokeWidth={1.5} pointerEvents="none" />
               </g>
            );
         })}
      </svg>
   );
}
