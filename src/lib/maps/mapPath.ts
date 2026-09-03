// -- Type Imports --
import type { MapPath, MapPathHandle, MapPathLineStyle } from '@/lib/types/map';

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

/** A stored `showLength` boolean survives; anything else (absent) defaults to true, so old routes keep their chip. */
function resolveShowLength(showLength: unknown): boolean {
   return typeof showLength === 'boolean' ? showLength : true;
}

/** A finite `[x, y]` world offset. */
function isVec2(value: unknown): value is [number, number] {
   return Array.isArray(value) && value.length === 2 && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

/**
 * Validates a stored manual-tangent list, keeping well-formed entries and coercing everything else to auto (null).
 * Returns `undefined` when there is no array or no manual tangent survives, so a handleless route stays handleless
 * (no fabricated tangents). Copies the offsets, so the result never aliases the stored row.
 */
function resolveHandles(handles: unknown): (MapPathHandle | null)[] | undefined {
   if (!Array.isArray(handles)) return undefined;
   const out = handles.map((entry) => {
      const handle = entry as { in?: unknown; out?: unknown } | null;
      return handle && isVec2(handle.in) && isVec2(handle.out) ? { in: [...handle.in], out: [...handle.out] } as MapPathHandle : null;
   });
   return out.some((entry) => entry != null) ? out : undefined;
}

/** True when a route carries at least one manual (hand-tuned) tangent. */
export function hasManualHandles(path: MapPath): boolean {
   return path.handles ? path.handles.some((handle) => handle != null) : false;
}

/**
 * Backfills a stored path's styling fields, migrating the legacy `smooth` boolean to `smoothness` and dropping
 * it. Retains every other field (id/points/color/label + any unknown), so it is faithful and idempotent. A stored
 * `handles` array is validated (bad entries coerced to auto); an absent one stays absent, never fabricated.
 */
export function normalizePath(raw: MapPath): MapPath {
   const src = raw as unknown as Record<string, unknown>;
   const { smooth, smoothness, lineStyle, width, handles, showLength, ...rest } = src;
   const resolvedHandles = resolveHandles(handles);
   return {
      ...rest,
      smoothness: resolveSmoothness(smoothness, smooth),
      lineStyle: resolveLineStyle(lineStyle),
      width: resolveWidth(width),
      showLength: resolveShowLength(showLength),
      ...(resolvedHandles ? { handles: resolvedHandles } : {}),
   } as unknown as MapPath;
}
