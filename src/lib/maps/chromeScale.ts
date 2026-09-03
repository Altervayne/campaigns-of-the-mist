/*
 * The chrome-scale factor: how much a node's screen-anchored chrome (POI pins, quick stamps, their labels,
 * region pills, and the distance/area reading chips) scales with the camera zoom. Off (the default) keeps chrome
 * a constant on-screen size; on, it rides the zoom so a zoomed-out big map declutters. Clamped so chrome never
 * vanishes or explodes at extreme zooms - geometry (areas/routes) already scales with the map and is untouched.
 */

/** Lower bound so zoomed-out chrome stays legible. */
export const CHROME_SCALE_MIN = 0.4;
/** Upper bound so zoomed-in chrome doesn't overwhelm the map. */
export const CHROME_SCALE_MAX = 2.5;

/** Clamps a raw factor into the legible range. */
export function clampChromeScale(value: number): number {
   return Math.min(CHROME_SCALE_MAX, Math.max(CHROME_SCALE_MIN, value));
}

/** The chrome-scale factor for a node: the clamped zoom when it scales with zoom, else 1 (constant size). */
export function chromeScaleFor(scalesWithZoom: boolean | undefined, zoom: number): number {
   return scalesWithZoom ? clampChromeScale(zoom) : 1;
}
