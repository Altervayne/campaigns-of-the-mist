// -- Type Imports --
import type { MapScale } from '@/lib/types/map';

/*
 * Scale math for the map surface. Pure data + geometry, no React. A node's scale is `unitsPerPx` real units
 * per LEVEL-0 (source) pixel, calibrated from a two-point segment of a known real distance. The world layer
 * renders at level-0 coords scaled by `viewport.zoom`, so on-screen pixels per real unit is `zoom / unitsPerPx`
 * - the scale bar reads that and picks a round unit count to span a comfortable on-screen width.
 */

/** A calibration line's endpoints in level-0/world coords. */
export type ScaleSegment = MapScale['segment'];

/** The scale bar's target on-screen span (px); the round-number chooser aims a bar near this width. */
export const SCALE_BAR_TARGET_PX = 90;

/** Straight-line length of a calibration segment in level-0 (source) pixels. */
export function segmentPixelLength(segment: ScaleSegment): number {
   return Math.hypot(segment.bx - segment.ax, segment.by - segment.ay);
}

/**
 * The `unitsPerPx` ratio from a calibration segment carrying a known real length, or `null` when the inputs
 * can't yield a finite positive ratio (a zero-length segment or a non-positive length).
 */
export function unitsPerPxFromSegment(segment: ScaleSegment, realLength: number): number | null {
   const px = segmentPixelLength(segment);
   if (!(px > 0) || !Number.isFinite(realLength) || !(realLength > 0)) return null;
   return realLength / px;
}

/** On-screen pixels per real unit at a given zoom: `zoom / unitsPerPx`. */
export function screenPxPerUnit(unitsPerPx: number, zoom: number): number {
   return zoom / unitsPerPx;
}

/**
 * Rounds a value to the nearest "nice" scale-bar quantum: 1, 2, or 5 times a power of ten. Keeps the bar's
 * unit count human-readable (a bar reads "5 mi", never "4.7 mi").
 */
export function niceScaleValue(value: number): number {
   if (!(value > 0) || !Number.isFinite(value)) return 0;
   const exponent = Math.floor(Math.log10(value));
   const base = 10 ** exponent;
   const fraction = value / base; // [1, 10)
   const niceFraction = fraction < 1.5 ? 1 : fraction < 3.5 ? 2 : fraction < 7.5 ? 5 : 10;
   return niceFraction * base;
}

/** A computed scale bar: a round `units` count and the on-screen `widthPx` it spans. */
export interface ScaleBar {
   units: number;
   widthPx: number;
}

/**
 * Chooses a scale bar for the current zoom: a round unit count (1/2/5 x 10^n) whose on-screen width sits near
 * {@link SCALE_BAR_TARGET_PX}. Returns `null` when the ratio/zoom can't produce a finite bar.
 */
export function niceScaleBar(unitsPerPx: number, zoom: number, targetPx = SCALE_BAR_TARGET_PX): ScaleBar | null {
   const pxPerUnit = screenPxPerUnit(unitsPerPx, zoom);
   if (!Number.isFinite(pxPerUnit) || pxPerUnit <= 0) return null;
   const units = niceScaleValue(targetPx / pxPerUnit);
   if (!(units > 0)) return null;
   return { units, widthPx: units * pxPerUnit };
}

/** Formats a scale-bar unit count without floating-point noise (nice values are short by construction). */
export function formatUnitCount(units: number): string {
   return String(Math.round(units * 1000) / 1000);
}

/**
 * Total length of a polyline in level-0 (source) pixels. Points are flat `[x0, y0, x1, y1, ...]` pairs
 * (the drawing-layer shape). Empty or a single point measures 0; a trailing lone coord is ignored.
 */
export function polylineLength(points: number[]): number {
   let total = 0;
   for (let i = 2; i < points.length; i += 2) {
      total += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
   }
   return total;
}

/** Converts a level-0 pixel length to real units under a node's calibrated scale. */
export function worldLengthToUnits(pxLength: number, scale: MapScale): number {
   return pxLength * scale.unitsPerPx;
}

/**
 * Formats a measured distance with magnitude-adaptive precision (short, like the scale bar's labels): whole
 * numbers past 100, one decimal past 10, two below. A non-finite input reads as zero.
 */
export function formatDistance(units: number, unit: string): string {
   if (!Number.isFinite(units)) return `0 ${unit}`;
   const abs = Math.abs(units);
   const rounded = abs >= 100 ? Math.round(units) : abs >= 10 ? Math.round(units * 10) / 10 : Math.round(units * 100) / 100;
   return `${rounded} ${unit}`;
}

/** Area of a circle from its LEVEL-0 (source) pixel radius. */
export function circleArea(radiusPx: number): number {
   return Math.PI * radiusPx * radiusPx;
}

/** Converts a level-0 pixel area to real square units under a node's scale (the length ratio, squared). */
export function worldAreaToUnits(pxArea: number, scale: MapScale): number {
   return pxArea * scale.unitsPerPx * scale.unitsPerPx;
}

/**
 * Formats a measured area with the same magnitude-adaptive precision as {@link formatDistance}, suffixed with
 * the unit and a superscript two. A non-finite input reads as zero.
 */
export function formatArea(units: number, unit: string): string {
   const suffix = `${unit}²`;
   if (!Number.isFinite(units)) return `0 ${suffix}`;
   const abs = Math.abs(units);
   const rounded = abs >= 100 ? Math.round(units) : abs >= 10 ? Math.round(units * 10) / 10 : Math.round(units * 100) / 100;
   return `${rounded} ${suffix}`;
}
