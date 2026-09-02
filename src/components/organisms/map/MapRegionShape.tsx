// -- React Imports --
import { useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

// -- Texture Imports --
import {
   REGION_DEFAULT_COLOR,
   REGION_SOLID_FILL_OPACITY,
   regionPatternId,
   textureNeedsPattern,
} from '@/lib/maps/regionTexture';

// -- Type Imports --
import type { MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

/*
 * One region as an SVG `<g>` INSIDE the world-transform (level-0 coords), so it scales and positions with
 * the map. Size rides the shape GEOMETRY (from the transform's scaleX/scaleY); the `<g>` carries only
 * translate + rotate so a `<pattern>` fill tiles in square, undistorted cells. rect + ellipse render today.
 * In the select tool a press drags the region (a press with no drag selects it) and a double-click opens the
 * area's detail window; a right-click opens a context menu. Entering the child map is the chrome pill. Inert
 * while a creation/calibrate tool is armed.
 */

/** Movement (screen px) under which a pointer press counts as a click, not a drag. */
const CLICK_SLOP_PX = 4;
const STROKE_WIDTH = 2;
const DASH = '6 4';

/** The SVG transform for a region's placement: translate + rotate only (scale is baked into the geometry). */
function regionPlacement(t: RegionTransform): string {
   return `translate(${t.x} ${t.y}) rotate(${t.rotation})`;
}

/** A region's fill: a pattern url, a translucent solid, or none. */
function regionFill(region: MapRegion): { fill: string; fillOpacity: number } {
   const texture = region.texture ?? 'none';
   if (textureNeedsPattern(texture)) return { fill: `url(#${regionPatternId(region.id, texture, region.textureScale)})`, fillOpacity: 1 };
   if (texture === 'solid') return { fill: region.color ?? REGION_DEFAULT_COLOR, fillOpacity: REGION_SOLID_FILL_OPACITY };
   return { fill: 'none', fillOpacity: 0 };
}

/** The sized shape for a region, centered at the local origin (size from the transform's scale). rect + ellipse today. */
function RegionShapeEl({ shape, transform, region, interactive, selected }: { shape: RegionShape; transform: RegionTransform; region: MapRegion; interactive: boolean; selected: boolean }) {
   const w = transform.scaleX;
   const h = transform.scaleY;
   const { fill, fillOpacity } = regionFill(region);
   // A selected region highlights in the theme ring (the SVG root carries `text-ring`, so `currentColor`
   // resolves to it): a solid, thicker outline, plus a faint wash when the region is otherwise unfilled so
   // it can never read as invisible. `currentColor` is used, not `rgb(var(--ring))` - CSS var() does not
   // resolve inside an SVG presentation attribute.
   const selectedUnfilled = selected && fillOpacity === 0;
   const common = {
      fill: selectedUnfilled ? 'currentColor' : fill,
      fillOpacity: selectedUnfilled ? 0.12 : fillOpacity,
      stroke: selected ? 'currentColor' : (region.color ?? REGION_DEFAULT_COLOR),
      strokeWidth: selected ? STROKE_WIDTH + 2 : STROKE_WIDTH,
      strokeDasharray: selected ? undefined : DASH,
      vectorEffect: 'non-scaling-stroke' as const,
      // The interior is the hit-target even when unfilled; inert when a tool is armed.
      pointerEvents: (interactive ? 'all' : 'none') as 'all' | 'none',
   };
   switch (shape.kind) {
      case 'rect':
         return <rect x={-w / 2} y={-h / 2} width={w} height={h} {...common} />;
      case 'ellipse':
         return <ellipse cx={0} cy={0} rx={w / 2} ry={h / 2} {...common} />;
      default:
         // regularPolygon / polygon / path are reserved; nothing authors them yet.
         return null;
   }
}

interface MapRegionShapeProps {
   region: MapRegion;
   /** Live camera zoom, to convert a screen drag delta into a world delta. */
   zoom: number;
   /** When false (a creation/calibrate tool active), the shape is inert. */
   interactive: boolean;
   selected: boolean;
   onSelect: (region: MapRegion) => void;
   onOpenDetails: (region: MapRegion) => void;
   onContextMenu: (region: MapRegion, event: ReactMouseEvent) => void;
   onMove: (id: string, x: number, y: number) => void;
}

export function MapRegionShape({ region, zoom, interactive, selected, onSelect, onOpenDetails, onContextMenu, onMove }: MapRegionShapeProps) {
   const dragRef = useRef<{ startX: number; startY: number; startWX: number; startWY: number; moved: boolean } | null>(null);

   const handlePointerDown = (event: ReactPointerEvent) => {
      if (!interactive || event.button !== 0) return;
      event.stopPropagation(); // never let a left press on a region fall through to the surface (deselect)
      const { x: startWX, y: startWY } = region.transform;
      dragRef.current = { startX: event.clientX, startY: event.clientY, startWX, startWY, moved: false };
      const onMoveEvent = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!drag.moved && Math.abs(moveEvent.clientX - drag.startX) < CLICK_SLOP_PX && Math.abs(moveEvent.clientY - drag.startY) < CLICK_SLOP_PX) return;
         drag.moved = true;
         // Screen delta -> world delta (divide by zoom); apply from the region's position at drag start.
         onMove(region.id, drag.startWX + (moveEvent.clientX - drag.startX) / zoom, drag.startWY + (moveEvent.clientY - drag.startY) / zoom);
      };
      const onUp = () => {
         window.removeEventListener('pointermove', onMoveEvent);
         window.removeEventListener('pointerup', onUp);
         const drag = dragRef.current;
         dragRef.current = null;
         if (drag && !drag.moved) onSelect(region);
      };
      window.addEventListener('pointermove', onMoveEvent);
      window.addEventListener('pointerup', onUp);
   };

   return (
      <g
         transform={regionPlacement(region.transform)}
         className={interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'}
         onPointerDown={interactive ? handlePointerDown : undefined}
         onDoubleClick={interactive ? () => onOpenDetails(region) : undefined}
         onContextMenu={interactive ? (event) => onContextMenu(region, event) : undefined}
      >
         <RegionShapeEl shape={region.shape} transform={region.transform} region={region} interactive={interactive} selected={selected} />
      </g>
   );
}
