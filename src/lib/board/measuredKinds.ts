// -- Type Imports --
import type { BoardItemKind } from '@/lib/types/board';

/*
 * Which board item kinds take a box axis from their measured content. The box writes that measure back
 * without a command, so it is a cache of the content rather than a user edit.
 */

/**
 * Kinds whose content height is the MINIMUM height (no internal scroll): the box measures its
 * content as a floor - it can be dragged taller (2D resize) but never shorter than the content,
 * and auto-grows when the content exceeds the current height. (Reusable by future form-like kinds.)
 */
const MIN_HEIGHT_KINDS = new Set<BoardItemKind>(['dice-tray', 'roll-table']);
export const isMinHeight = (kind: BoardItemKind): boolean => MIN_HEIGHT_KINDS.has(kind);

/**
 * Kinds whose height FITS their content exactly - it grows AND shrinks to hug the measured content
 * (no manual resize; these are bare embeds). The character element tracks its theme rows so removing
 * a card shortens it, unlike the grow-only min-height floor.
 */
const FIT_CONTENT_KINDS = new Set<BoardItemKind>(['character']);
export const isFitContent = (kind: BoardItemKind): boolean => FIT_CONTENT_KINDS.has(kind);

/**
 * Kinds whose WIDTH fits their content exactly - grows AND shrinks to hug the measured width (no
 * manual resize). A board card has no width grip; its width is purely content-driven (one face in
 * flip, two side by side), so it width-fits while its height stays static (the card is a fixed h-150).
 */
const FIT_WIDTH_KINDS = new Set<BoardItemKind>(['card']);
export const isFitWidth = (kind: BoardItemKind): boolean => FIT_WIDTH_KINDS.has(kind);

/**
 * Kinds whose box fits its content on BOTH axes - it grows AND shrinks to hug the measured text (no
 * manual resize). A bare text element auto-hugs as you type; scoped to text for now (drawing/portals may
 * share it later - don't generalize prematurely).
 */
const FIT_BOTH_KINDS = new Set<BoardItemKind>(['text']);
export const isFitBoth = (kind: BoardItemKind): boolean => FIT_BOTH_KINDS.has(kind);

/** Any of these behaviours measures content into the box; only the synced axis + rule differ. */
export const measuresContent = (kind: BoardItemKind): boolean => isMinHeight(kind) || isFitContent(kind) || isFitWidth(kind) || isFitBoth(kind);
