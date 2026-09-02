// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { DEFAULT_PATH_WIDTH, LEGACY_SMOOTH_SMOOTHNESS, MAX_PATH_WIDTH, MIN_PATH_WIDTH, normalizePath } from './mapPath';

// -- Type Imports --
import type { MapPath } from '@/lib/types/map';

/*
 * `normalizePath` backfills a stored route's styling fields on read: the legacy `smooth` boolean maps to a
 * `smoothness` amount, and missing `lineStyle`/`width` take their defaults. It is faithful (unknown fields
 * survive, the legacy flag is dropped) and idempotent.
 */

/** Casts a legacy/partial shape to MapPath for the normalizer (the stored data predates the current fields). */
const raw = (value: Record<string, unknown>): MapPath => value as unknown as MapPath;

describe('normalizePath', () => {
   it('maps the legacy smooth:true to a mid curve amount', () => {
      const out = normalizePath(raw({ id: 'a', points: [0, 0, 10, 10], smooth: true }));
      expect(out.smoothness).toBe(LEGACY_SMOOTH_SMOOTHNESS);
      expect('smooth' in out).toBe(false);
   });

   it('maps legacy smooth:false / absent to straight (0)', () => {
      expect(normalizePath(raw({ id: 'a', points: [], smooth: false })).smoothness).toBe(0);
      expect(normalizePath(raw({ id: 'a', points: [] })).smoothness).toBe(0);
   });

   it('defaults a missing lineStyle to solid and a missing width to the default', () => {
      const out = normalizePath(raw({ id: 'a', points: [], smooth: true }));
      expect(out.lineStyle).toBe('solid');
      expect(out.width).toBe(DEFAULT_PATH_WIDTH);
   });

   it('keeps a valid new-shape path unchanged (idempotent)', () => {
      const path: MapPath = { id: 'a', points: [0, 0, 5, 5], color: '#abcdef', smoothness: 0.8, lineStyle: 'dashed', width: 6, label: 'Trail' };
      expect(normalizePath(path)).toEqual(path);
   });

   it('clamps smoothness into [0,1] and width into range', () => {
      expect(normalizePath(raw({ id: 'a', points: [], smoothness: 5 })).smoothness).toBe(1);
      expect(normalizePath(raw({ id: 'a', points: [], smoothness: -2 })).smoothness).toBe(0);
      expect(normalizePath(raw({ id: 'a', points: [], width: 999 })).width).toBe(MAX_PATH_WIDTH);
      expect(normalizePath(raw({ id: 'a', points: [], width: 0 })).width).toBe(DEFAULT_PATH_WIDTH);
      expect(normalizePath(raw({ id: 'a', points: [], width: -3 })).width).toBe(DEFAULT_PATH_WIDTH);
      expect(normalizePath(raw({ id: 'a', points: [], width: MIN_PATH_WIDTH })).width).toBe(MIN_PATH_WIDTH);
   });

   it('rejects an invalid lineStyle, falling back to solid', () => {
      expect(normalizePath(raw({ id: 'a', points: [], lineStyle: 'zigzag' })).lineStyle).toBe('solid');
   });

   it('retains id/points/color/label and any unknown fields', () => {
      const out = normalizePath(raw({ id: 'x', points: [1, 2], color: '#fff', label: 'Road', future: 42 }));
      expect(out.id).toBe('x');
      expect(out.points).toEqual([1, 2]);
      expect(out.color).toBe('#fff');
      expect(out.label).toBe('Road');
      expect((out as unknown as Record<string, unknown>).future).toBe(42);
   });
});
