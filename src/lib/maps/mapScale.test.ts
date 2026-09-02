// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import {
   SCALE_BAR_TARGET_PX,
   circleArea,
   formatArea,
   formatDistance,
   formatUnitCount,
   niceScaleBar,
   niceScaleValue,
   polylineLength,
   screenPxPerUnit,
   segmentPixelLength,
   unitsPerPxFromSegment,
   worldAreaToUnits,
   worldLengthToUnits,
} from './mapScale';

// -- Type Imports --
import type { MapScale } from '@/lib/types/map';

/*
 * The scale module: a calibration segment + real length yields the units-per-pixel ratio, the ratio + zoom
 * yields on-screen pixels per unit, and the scale bar picks a round unit count spanning a comfortable width.
 */

describe('mapScale', () => {
   it('measures a segment length in level-0 pixels', () => {
      expect(segmentPixelLength({ ax: 0, ay: 0, bx: 3, by: 4 })).toBe(5); // 3-4-5
      expect(segmentPixelLength({ ax: 10, ay: 10, bx: 10, by: 10 })).toBe(0);
   });

   it('derives units-per-pixel from a segment carrying a known real length', () => {
      // 200px span = 10 units -> 0.05 units/px.
      expect(unitsPerPxFromSegment({ ax: 0, ay: 0, bx: 200, by: 0 }, 10)).toBeCloseTo(0.05);
      // Diagonal 3-4-5 span = 5px; 15 units -> 3 units/px.
      expect(unitsPerPxFromSegment({ ax: 0, ay: 0, bx: 3, by: 4 }, 15)).toBeCloseTo(3);
   });

   it('rejects a degenerate calibration (zero-length segment or non-positive length)', () => {
      expect(unitsPerPxFromSegment({ ax: 5, ay: 5, bx: 5, by: 5 }, 10)).toBeNull();
      expect(unitsPerPxFromSegment({ ax: 0, ay: 0, bx: 100, by: 0 }, 0)).toBeNull();
      expect(unitsPerPxFromSegment({ ax: 0, ay: 0, bx: 100, by: 0 }, -5)).toBeNull();
      expect(unitsPerPxFromSegment({ ax: 0, ay: 0, bx: 100, by: 0 }, NaN)).toBeNull();
   });

   it('scales on-screen pixels per unit with zoom', () => {
      // 0.05 units/px at zoom 1 -> 20 screen px per unit; doubling zoom doubles it.
      expect(screenPxPerUnit(0.05, 1)).toBeCloseTo(20);
      expect(screenPxPerUnit(0.05, 2)).toBeCloseTo(40);
      expect(screenPxPerUnit(0.05, 0.5)).toBeCloseTo(10);
   });

   it('rounds to a nice 1/2/5 x 10^n quantum', () => {
      expect(niceScaleValue(1)).toBe(1);
      expect(niceScaleValue(1.2)).toBe(1);
      expect(niceScaleValue(1.6)).toBe(2);
      expect(niceScaleValue(3)).toBe(2);
      expect(niceScaleValue(4)).toBe(5);
      expect(niceScaleValue(8)).toBe(10);
      expect(niceScaleValue(23)).toBe(20);
      expect(niceScaleValue(470)).toBe(500);
      expect(niceScaleValue(0.03)).toBeCloseTo(0.02);
      expect(niceScaleValue(0)).toBe(0);
   });

   it('builds a scale bar of a round unit count near the target width', () => {
      // 0.05 units/px, zoom 1 -> 20 px/unit; target 90px -> ~4.5 units -> nice 5 -> 100px.
      const bar = niceScaleBar(0.05, 1, 90);
      expect(bar).not.toBeNull();
      expect(bar!.units).toBe(5);
      expect(bar!.widthPx).toBeCloseTo(100);
   });

   it('keeps the bar within a comfortable band across a wide zoom range', () => {
      // Across four decades of zoom the chosen bar stays roughly target-sized (never microscopic or huge).
      for (const zoom of [0.02, 0.1, 0.5, 1, 2, 4, 8]) {
         const bar = niceScaleBar(0.05, zoom);
         expect(bar).not.toBeNull();
         expect(bar!.widthPx).toBeGreaterThan(SCALE_BAR_TARGET_PX * 0.45);
         expect(bar!.widthPx).toBeLessThan(SCALE_BAR_TARGET_PX * 1.8);
      }
   });

   it('returns no bar for a non-finite or non-positive ratio/zoom', () => {
      expect(niceScaleBar(0.05, 0)).toBeNull();
      expect(niceScaleBar(Infinity, 1)).toBeNull();
      expect(niceScaleBar(0.05, -1)).toBeNull();
   });

   it('formats unit counts without floating-point noise', () => {
      expect(formatUnitCount(5)).toBe('5');
      expect(formatUnitCount(0.5)).toBe('0.5');
      expect(formatUnitCount(0.2)).toBe('0.2');
      expect(formatUnitCount(500)).toBe('500');
   });
});

/*
 * Measurements derive a real quantity from level-0 geometry and a node's scale, then format it short: a ruler's
 * length (polyline length x unitsPerPx) and a compass's radius + enclosed area. Every quantity is derived from
 * stored geometry, never itself stored.
 */
describe('mapScale measurement', () => {
   it('sums a polyline length from flat point pairs', () => {
      expect(polylineLength([])).toBe(0); // empty
      expect(polylineLength([5, 5])).toBe(0); // a single point
      expect(polylineLength([0, 0, 3, 4])).toBe(5); // one 3-4-5 segment
      expect(polylineLength([0, 0, 3, 4, 3, 4])).toBe(5); // a zero-length segment adds nothing
      expect(polylineLength([0, 0, 0, 10, 10, 10])).toBe(20); // two orthogonal segments
   });

   it('derives a compass radius from its center + edge point (level-0 pixels)', () => {
      // A compass stores [cx, cy, ex, ey]; its radius is the straight distance between the two.
      expect(polylineLength([0, 0, 3, 4])).toBe(5); // 3-4-5 radius
      expect(polylineLength([10, 10, 10, 40])).toBe(30); // vertical radius
   });

   it('derives real units from a level-0 length under a scale', () => {
      const scale: MapScale = { unitsPerPx: 0.05, unit: 'mi', segment: { ax: 0, ay: 0, bx: 200, by: 0 } };
      expect(worldLengthToUnits(200, scale)).toBeCloseTo(10);
      expect(worldLengthToUnits(0, scale)).toBe(0);
   });

   it('computes a circle area from its level-0 radius', () => {
      expect(circleArea(0)).toBe(0);
      expect(circleArea(10)).toBeCloseTo(Math.PI * 100);
      expect(circleArea(3)).toBeCloseTo(Math.PI * 9);
   });

   it('derives real square units from a level-0 area under a scale (length ratio squared)', () => {
      const scale: MapScale = { unitsPerPx: 0.05, unit: 'mi', segment: { ax: 0, ay: 0, bx: 200, by: 0 } };
      // A 100px radius spans 5 units; its area (pi*100^2 px) reads as pi*5^2 unit^2.
      expect(worldAreaToUnits(circleArea(100), scale)).toBeCloseTo(Math.PI * 25);
      expect(worldAreaToUnits(0, scale)).toBe(0);
   });

   it('formats a distance with magnitude-adaptive precision', () => {
      expect(formatDistance(0, 'mi')).toBe('0 mi');
      expect(formatDistance(3.74213, 'mi')).toBe('3.74 mi');
      expect(formatDistance(12.47, 'mi')).toBe('12.5 mi');
      expect(formatDistance(347.8, 'km')).toBe('348 km');
      expect(formatDistance(NaN, 'hexes')).toBe('0 hexes');
   });

   it('formats an area with magnitude-adaptive precision and a squared unit', () => {
      expect(formatArea(0, 'mi')).toBe('0 mi²');
      expect(formatArea(3.74213, 'mi')).toBe('3.74 mi²');
      expect(formatArea(12.47, 'mi')).toBe('12.5 mi²');
      expect(formatArea(347.8, 'km')).toBe('348 km²');
      expect(formatArea(NaN, 'hexes')).toBe('0 hexes²');
   });
});
