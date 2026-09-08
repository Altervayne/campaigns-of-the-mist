// -- Type Imports --
import type { PinStyle } from '@/lib/types/board';
import type { Point } from '@/lib/geometry/point';
import type { PinOutline, RectLike } from './boardConnections';

/*
 * The board-pin style registry: the stable key set, the picker's grid order, a resolver with a safe
 * fallback, and each style's connection-clip outline. Mirrors the portal-icon resolver idiom - a stored
 * key must keep resolving forever, and an unknown value falls back to `ball` rather than breaking a
 * render. The outlines are the glyph silhouettes a connection endpoint clips to (see `pinOutline`).
 */

/** The default style; a pin with no stored style reads as this. */
export const DEFAULT_PIN_STYLE: PinStyle = 'ball';

/** The styles in picker/grid order (ball first as the default). */
export const PIN_STYLES: readonly PinStyle[] = [
   'ball', 'bullseye', 'rounded', 'diamond', 'hexagon', 'gem', 'star',
   'sparkle', 'heart', 'rosette', 'shield', 'crosshair', 'marker',
];

const PIN_STYLE_SET: ReadonlySet<string> = new Set(PIN_STYLES);

/** Resolves a stored style to a known one, falling back to `ball` for an absent or unknown value. */
export function resolvePinStyle(style: string | undefined): PinStyle {
   return style !== undefined && PIN_STYLE_SET.has(style) ? style as PinStyle : DEFAULT_PIN_STYLE;
}

// -- Outline registry --------------------------------------------------------
//
// Each glyph's silhouette in viewBox 0..24 coords (verbatim from `BoardPinGlyph`, so they audit against
// the drawn paths), normalized to centre-origin units on read. Angular shapes list exact vertices;
// curved shapes sample their cubics/arcs to ~1..3 viewBox-unit chords (sub-pixel silhouette error at the
// live box size). Concave shapes (star, sparkle, heart, rosette) keep their true inner vertices; the
// clip's outermost-crossing rule handles the notches.

function dist(a: Point, b: Point): number {
   return Math.hypot(a.x - b.x, a.y - b.y);
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
   const u = 1 - t;
   const a = u * u * u;
   const b = 3 * u * u * t;
   const c = 3 * u * t * t;
   const d = t * t * t;
   return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

/** Append a cubic's samples (t = step..1) to `out`; the start anchor is assumed already present. */
function sampleCubic(out: Point[], p0: Point, p1: Point, p2: Point, p3: Point): void {
   const steps = Math.max(1, Math.min(6, Math.round(dist(p0, p3) / 3)));
   for (let i = 1; i <= steps; i++) out.push(cubicAt(p0, p1, p2, p3, i / steps));
}

/** Append an arc of `steps` samples (i = 1..steps) from angle `a0` to `a1` on a circle. */
function sampleArc(out: Point[], cx: number, cy: number, r: number, a0: number, a1: number, steps: number): void {
   for (let i = 1; i <= steps; i++) {
      const a = a0 + (a1 - a0) * (i / steps);
      out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
   }
}

function circleOutline(rViewBox: number): PinOutline {
   return { kind: 'circle', r: rViewBox / 24 };
}

/** Normalize viewBox points to centre-origin, dropping a trailing vertex that closes back on the first. */
function polygonOutline(points: Point[]): PinOutline {
   const norm = points.map((p) => ({ x: p.x / 24 - 0.5, y: p.y / 24 - 0.5 }));
   const first = norm[0];
   const last = norm[norm.length - 1];
   if (norm.length > 1 && Math.abs(first.x - last.x) < 1e-9 && Math.abs(first.y - last.y) < 1e-9) norm.pop();
   return { kind: 'polygon', points: norm };
}

function shieldViewBox(): Point[] {
   const o: Point[] = [{ x: 12, y: 2.6 }, { x: 20, y: 5.2 }, { x: 20, y: 11 }];
   sampleCubic(o, { x: 20, y: 11 }, { x: 20, y: 16.4 }, { x: 16.2, y: 19.8 }, { x: 12, y: 21.4 });
   sampleCubic(o, { x: 12, y: 21.4 }, { x: 7.8, y: 19.8 }, { x: 4, y: 16.4 }, { x: 4, y: 11 });
   o.push({ x: 4, y: 5.2 });
   return o;
}

function sparkleViewBox(): Point[] {
   const o: Point[] = [{ x: 12, y: 1.8 }];
   sampleCubic(o, { x: 12, y: 1.8 }, { x: 13, y: 8 }, { x: 16, y: 11 }, { x: 22.2, y: 12 });
   sampleCubic(o, { x: 22.2, y: 12 }, { x: 16, y: 13 }, { x: 13, y: 16 }, { x: 12, y: 22.2 });
   sampleCubic(o, { x: 12, y: 22.2 }, { x: 11, y: 16 }, { x: 8, y: 13 }, { x: 1.8, y: 12 });
   sampleCubic(o, { x: 1.8, y: 12 }, { x: 8, y: 11 }, { x: 11, y: 8 }, { x: 12, y: 1.8 });
   return o;
}

function heartViewBox(): Point[] {
   const o: Point[] = [{ x: 12, y: 20.5 }];
   sampleCubic(o, { x: 12, y: 20.5 }, { x: 12, y: 20.5 }, { x: 3, y: 14.6 }, { x: 3, y: 8.9 });
   sampleCubic(o, { x: 3, y: 8.9 }, { x: 3, y: 5.9 }, { x: 5.3, y: 3.9 }, { x: 7.9, y: 3.9 });
   sampleCubic(o, { x: 7.9, y: 3.9 }, { x: 9.7, y: 3.9 }, { x: 11.2, y: 4.9 }, { x: 12, y: 6.4 });
   sampleCubic(o, { x: 12, y: 6.4 }, { x: 12.8, y: 4.9 }, { x: 14.3, y: 3.9 }, { x: 16.1, y: 3.9 });
   sampleCubic(o, { x: 16.1, y: 3.9 }, { x: 18.7, y: 3.9 }, { x: 21, y: 5.9 }, { x: 21, y: 8.9 });
   sampleCubic(o, { x: 21, y: 8.9 }, { x: 21, y: 14.6 }, { x: 12, y: 20.5 }, { x: 12, y: 20.5 });
   return o;
}

function markerViewBox(): Point[] {
   const o: Point[] = [{ x: 12, y: 24 }];
   sampleCubic(o, { x: 12, y: 24 }, { x: 9.4, y: 18.2 }, { x: 4.6, y: 13.6 }, { x: 4.6, y: 9 });
   sampleArc(o, 12, 9, 7.4, Math.PI, 2 * Math.PI, 7); // bulb: (4.6,9) over the top to (19.4,9)
   sampleCubic(o, { x: 19.4, y: 9 }, { x: 19.4, y: 13.6 }, { x: 14.6, y: 18.2 }, { x: 12, y: 24 });
   return o;
}

// The rosette is the union of 4 lobe discs + a centre bridge disc; the union is star-shaped from the
// centre, so its boundary in a direction is the farthest disc surface there. Sample that at even angles.
function rosetteViewBox(): Point[] {
   const discs = [
      { cx: 12, cy: 5.6, r: 4 }, { cx: 12, cy: 18.4, r: 4 }, { cx: 5.6, cy: 12, r: 4 }, { cx: 18.4, cy: 12, r: 4 },
      { cx: 12, cy: 12, r: 3.4 },
   ];
   const pts: Point[] = [];
   const n = 24;
   for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let best = 0;
      for (const disc of discs) {
         const ox = 12 - disc.cx;
         const oy = 12 - disc.cy;
         const b = ox * dx + oy * dy;
         const c = ox * ox + oy * oy - disc.r * disc.r;
         const d = b * b - c;
         if (d < 0) continue;
         const t = -b + Math.sqrt(d); // far intersection
         if (t > best) best = t;
      }
      pts.push({ x: 12 + dx * best, y: 12 + dy * best });
   }
   return pts;
}

/*
 * Each style's clip outline, in normalized centre-origin units. `ball` clips to the box/2 circle (its
 * CSS dome fills the box). `rounded` is `undefined`: its inset square reuses the rect+radius edge math
 * (see `roundedPinRect`), which is exact. Every other style clips to its inset silhouette.
 */
const PIN_OUTLINES: Record<PinStyle, PinOutline | undefined> = {
   ball: circleOutline(12),
   bullseye: circleOutline(9.5),
   crosshair: circleOutline(8.6),
   rounded: undefined,
   diamond: polygonOutline([{ x: 12, y: 2.6 }, { x: 21.4, y: 12 }, { x: 12, y: 21.4 }, { x: 2.6, y: 12 }]),
   gem: polygonOutline([{ x: 6, y: 4 }, { x: 18, y: 4 }, { x: 21.5, y: 9 }, { x: 12, y: 21.5 }, { x: 2.5, y: 9 }]),
   hexagon: polygonOutline([{ x: 12, y: 2.5 }, { x: 20.2, y: 7.25 }, { x: 20.2, y: 16.75 }, { x: 12, y: 21.5 }, { x: 3.8, y: 16.75 }, { x: 3.8, y: 7.25 }]),
   star: polygonOutline([
      { x: 12, y: 2.3 }, { x: 14.85, y: 8.9 }, { x: 21.9, y: 9.6 }, { x: 16.6, y: 14.35 }, { x: 18.1, y: 21.3 },
      { x: 12, y: 17.6 }, { x: 5.9, y: 21.3 }, { x: 7.4, y: 14.35 }, { x: 2.1, y: 9.6 }, { x: 9.15, y: 8.9 },
   ]),
   sparkle: polygonOutline(sparkleViewBox()),
   heart: polygonOutline(heartViewBox()),
   rosette: polygonOutline(rosetteViewBox()),
   shield: polygonOutline(shieldViewBox()),
   marker: polygonOutline(markerViewBox()),
};

/** A style's connection-clip outline, or `undefined` for `rounded` (which reuses `roundedPinRect`). */
export function pinOutline(style: PinStyle): PinOutline | undefined {
   return PIN_OUTLINES[style];
}

// The rounded glyph is a square inset to viewBox 3.5..20.5 with corner radius 4.5. Its endpoint reuses
// the exact rect+corner-radius clip on that inset rect rather than a sampled outline.
const ROUNDED_INSET = 3.5 / 24;
const ROUNDED_RADIUS = 4.5 / 24;

/** The rect+radius a `rounded` pin's connection clips to: its inset visible square, in world units. */
export function roundedPinRect(x: number, y: number, w: number, h: number): RectLike {
   const ix = w * ROUNDED_INSET;
   const iy = h * ROUNDED_INSET;
   return { x: x + ix, y: y + iy, width: w - 2 * ix, height: h - 2 * iy, radius: w * ROUNDED_RADIUS };
}
