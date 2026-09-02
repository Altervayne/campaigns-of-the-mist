/*
 * The shared content-colour palette offered by every map colour picker (POI marker, region fill, and the
 * toolbar swatch). One source so the swatches can't drift. These are content colours, not chrome, so they
 * are fixed hexes rather than theme tokens.
 */
export const MAP_COLOR_PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#0f172a'] as const;
