// -- Type Imports --
import type { MapPath, MapPathLineStyle } from '@/lib/types/map';

/*
 * The MapPath model's defaults + the load-time backfill. A path's styling fields (`smoothness`, `lineStyle`,
 * `width`) postdate the first stored routes, so `normalizePath` fills them on read: it never mutates the row,
 * so a lazy re-save carries the normalized shape forward without a migration. Faithful to what is stored -
 * unknown fields survive, and the legacy `smooth` boolean maps to a sensible curve amount.
 */

/** Default core thickness (screen px at zoom 1) for a new path and the backfill of a missing width. */
export const DEFAULT_PATH_WIDTH = 3;
/** Thickness bounds + step for the editor control. */
export const MIN_PATH_WIDTH = 1;
export const MAX_PATH_WIDTH = 12;
export const PATH_WIDTH_STEP = 1;

/** A new path draws straight; the smoothness slider curves it. */
export const DEFAULT_PATH_SMOOTHNESS = 0;
/** The legacy `smooth: true` maps here (the classic Catmull-Rom tension, so old routes render unchanged). */
export const LEGACY_SMOOTH_SMOOTHNESS = 0.5;

/** A new path's stroke pattern. */
export const DEFAULT_PATH_LINE_STYLE: MapPathLineStyle = 'solid';

/** Clamps a thickness into the editor's range. */
export function clampPathWidth(width: number): number {
   return Math.min(MAX_PATH_WIDTH, Math.max(MIN_PATH_WIDTH, width));
}

/** Clamps a curve amount into [0, 1]. */
export function clampSmoothness(amount: number): number {
   return Math.min(1, Math.max(0, amount));
}

function resolveSmoothness(smoothness: unknown, smooth: unknown): number {
   if (typeof smoothness === 'number' && Number.isFinite(smoothness)) return clampSmoothness(smoothness);
   if (smooth === true) return LEGACY_SMOOTH_SMOOTHNESS;
   return DEFAULT_PATH_SMOOTHNESS;
}

function resolveLineStyle(lineStyle: unknown): MapPathLineStyle {
   return lineStyle === 'dashed' || lineStyle === 'dotted' || lineStyle === 'solid' ? lineStyle : DEFAULT_PATH_LINE_STYLE;
}

function resolveWidth(width: unknown): number {
   return typeof width === 'number' && Number.isFinite(width) && width > 0 ? clampPathWidth(width) : DEFAULT_PATH_WIDTH;
}

/**
 * Backfills a stored path's styling fields, migrating the legacy `smooth` boolean to `smoothness` and dropping
 * it. Retains every other field (id/points/color/label + any unknown), so it is faithful and idempotent.
 */
export function normalizePath(raw: MapPath): MapPath {
   const src = raw as unknown as Record<string, unknown>;
   const { smooth, smoothness, lineStyle, width, ...rest } = src;
   return {
      ...rest,
      smoothness: resolveSmoothness(smoothness, smooth),
      lineStyle: resolveLineStyle(lineStyle),
      width: resolveWidth(width),
   } as unknown as MapPath;
}
