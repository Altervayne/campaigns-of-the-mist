// -- React Imports --
import { useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

// -- Texture Imports --
import {
   REGION_DEFAULT_COLOR,
   REGION_SOLID_FILL_OPACITY,
   regionPatternId,
   textureNeedsPattern,
} from '@/lib/maps/regionTexture';

// -- Geometry Imports --
import { regularPolygonVertices } from '@/lib/maps/regionGeometry';
import { closedPathD } from '@/lib/maps/mapPathSmooth';
import { REGION_PATH_SMOOTHNESS } from '@/lib/maps/regionAuthoring';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { Vec2 } from '@/lib/geometry/vector';
import type { MapPathHandle, MapRegion, RegionShape, RegionTransform } from '@/lib/types/map';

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

/**
 * A `<polygon>` points attribute from a LOCAL ring, with the transform's scale baked in (so, like rect/ellipse,
 * the `<g>` stays a clean translate+rotate and a pattern fill tiles in square cells). Point kinds carry their
 * size in the scale, so this covers both a unit regularPolygon and a raw-vertex polygon.
 */
function scaledPolygonPoints(ring: Vec2[], scaleX: number, scaleY: number): string {
   return ring.map((point) => `${point.x * scaleX},${point.y * scaleY}`).join(' ');
}

/** A path region's `d`, with the transform's scale baked into the vertices AND the manual tangent offsets. */
function scaledPathD(points: number[], handles: (MapPathHandle | null)[] | undefined, scaleX: number, scaleY: number): string {
   const scaledPoints = points.map((value, index) => (index % 2 === 0 ? value * scaleX : value * scaleY));
   // Auto-tangents derive from the (already scaled) points, so only the manual offsets need scaling here.
   const scaledHandles = handles?.map((handle) =>
      handle ? { in: [handle.in[0] * scaleX, handle.in[1] * scaleY], out: [handle.out[0] * scaleX, handle.out[1] * scaleY] } as MapPathHandle : null,
   );
   return closedPathD(scaledPoints, REGION_PATH_SMOOTHNESS, scaledHandles);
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
      case 'regularPolygon':
         // Unit vertices (circumradius 0.5) scaled by the transform's size, so the polygon inscribes the box.
         return <polygon points={scaledPolygonPoints(regularPolygonVertices(shape.sides), w, h)} {...common} />;
      case 'polygon':
         // Raw local vertices with the transform's scale applied (point-kind scaling rides the transform).
         return <polygon points={scaledPolygonPoints(shape.points, transform.scaleX, transform.scaleY)} {...common} />;
      case 'path':
         // Closed bezier outline; scale baked into the vertices + tangents, even-odd fill matching the hit-test.
         return <path d={scaledPathD(shape.points, shape.handles, transform.scaleX, transform.scaleY)} fillRule="evenodd" strokeLinejoin="round" {...common} />;
   }
}

interface MapRegionShapeProps {
   region: MapRegion;
   /** Live camera zoom, to convert a screen drag delta into a world delta. */
   zoom: number;
   /** When false (a creation/calibrate tool active), the shape is inert. */
   interactive: boolean;
   /** When false (the locked View mode), a press can still select/open/enter but never drags the region. */
   editable: boolean;
   selected: boolean;
   /** When true (excluded by the legend tag filter's dim mode), the region fades but stays fully interactive (openable/enterable). */
   dimmed: boolean;
   onSelect: (region: MapRegion) => void;
   onOpenDetails: (region: MapRegion) => void;
   onContextMenu: (region: MapRegion, event: ReactMouseEvent) => void;
   onMove: (id: string, x: number, y: number) => void;
}

export function MapRegionShape({ region, zoom, interactive, editable, selected, dimmed, onSelect, onOpenDetails, onContextMenu, onMove }: MapRegionShapeProps) {
   const dragRef = useRef<{ startX: number; startY: number; startWX: number; startWY: number; moved: boolean } | null>(null);

   const handlePointerDown = (event: ReactPointerEvent) => {
      if (!interactive || event.button !== 0) return;
      event.stopPropagation(); // never let a left press on a region fall through to the surface (deselect)
      const { x: startWX, y: startWY } = region.transform;
      dragRef.current = { startX: event.clientX, startY: event.clientY, startWX, startWY, moved: false };
      const onMoveEvent = (moveEvent: PointerEvent) => {
         const drag = dragRef.current;
         if (!drag) return;
         if (!editable) return; // View: a press selects on release, never moves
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
         // A dimmed region (tag-filtered in dim mode) fades but keeps every interaction, so it stays
         // enterable/openable; this is intentional.
         className={cn(interactive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none', dimmed && 'opacity-40')}
         onPointerDown={interactive ? handlePointerDown : undefined}
         onDoubleClick={interactive ? () => onOpenDetails(region) : undefined}
         onContextMenu={interactive ? (event) => onContextMenu(region, event) : undefined}
      >
         <RegionShapeEl shape={region.shape} transform={region.transform} region={region} interactive={interactive} selected={selected} />
      </g>
   );
}
