import { describe, expect, it } from 'vitest';

import { resolveMapKeyAction, resolveMapKeyBinding, type MapToolContext } from './mapKeyBindings';

describe('resolveMapKeyBinding', () => {
   it('arms Select and Fit in both modes', () => {
      expect(resolveMapKeyBinding('v', false)?.action).toBe('select');
      expect(resolveMapKeyBinding('v', true)?.action).toBe('select');
      expect(resolveMapKeyBinding('f', false)?.action).toBe('fit');
      expect(resolveMapKeyBinding('f', true)?.action).toBe('fit');
   });

   it('gates the authoring tools behind Edit mode', () => {
      const authoring = { p: 'poi', q: 'quick', r: 'region', t: 'path', m: 'measure', c: 'calibrate', a: 'assemble' } as const;
      for (const [key, action] of Object.entries(authoring)) {
         expect(resolveMapKeyBinding(key, true)?.action).toBe(action);
         expect(resolveMapKeyBinding(key, false)).toBeNull();
      }
   });

   it('is case-insensitive', () => {
      expect(resolveMapKeyBinding('R', true)?.action).toBe('region');
      expect(resolveMapKeyBinding('A', true)?.action).toBe('assemble');
   });

   it('returns null for an unbound key', () => {
      expect(resolveMapKeyBinding('z', true)).toBeNull();
      expect(resolveMapKeyBinding('1', true)).toBeNull();
      expect(resolveMapKeyBinding('Enter', true)).toBeNull();
   });
});

describe('resolveMapKeyAction', () => {
   const ctx = (over: Partial<MapToolContext> = {}): MapToolContext => ({ tool: 'select', regionKind: 'rect', measureKind: 'ruler', ...over });

   it('arms a tool on first press (not on that tool)', () => {
      expect(resolveMapKeyAction('r', true, ctx())).toEqual({ type: 'setTool', tool: 'region' });
      expect(resolveMapKeyAction('m', true, ctx())).toEqual({ type: 'setTool', tool: 'measure' });
      expect(resolveMapKeyAction('v', true, ctx({ tool: 'region' }))).toEqual({ type: 'setTool', tool: 'select' });
   });

   it('cycles the region shape (wrapping) when Region is already active', () => {
      expect(resolveMapKeyAction('r', true, ctx({ tool: 'region', regionKind: 'rect' }))).toEqual({ type: 'setRegionKind', kind: 'ellipse' });
      expect(resolveMapKeyAction('r', true, ctx({ tool: 'region', regionKind: 'ellipse' }))).toEqual({ type: 'setRegionKind', kind: 'regularPolygon' });
      expect(resolveMapKeyAction('r', true, ctx({ tool: 'region', regionKind: 'regularPolygon' }))).toEqual({ type: 'setRegionKind', kind: 'polygon' });
      expect(resolveMapKeyAction('r', true, ctx({ tool: 'region', regionKind: 'polygon' }))).toEqual({ type: 'setRegionKind', kind: 'path' });
      // wraps back to the first shape
      expect(resolveMapKeyAction('r', true, ctx({ tool: 'region', regionKind: 'path' }))).toEqual({ type: 'setRegionKind', kind: 'rect' });
   });

   it('cycles the measure kind (wrapping) when Measure is already active', () => {
      expect(resolveMapKeyAction('m', true, ctx({ tool: 'measure', measureKind: 'ruler' }))).toEqual({ type: 'setMeasureKind', kind: 'compass' });
      expect(resolveMapKeyAction('m', true, ctx({ tool: 'measure', measureKind: 'compass' }))).toEqual({ type: 'setMeasureKind', kind: 'ruler' });
   });

   it('never cycles the pin tools: P/Q always arm their own subtype', () => {
      expect(resolveMapKeyAction('p', true, ctx({ tool: 'poi' }))).toEqual({ type: 'setTool', tool: 'poi' });
      expect(resolveMapKeyAction('q', true, ctx({ tool: 'quick' }))).toEqual({ type: 'setTool', tool: 'quick' });
      expect(resolveMapKeyAction('p', true, ctx({ tool: 'quick' }))).toEqual({ type: 'setTool', tool: 'poi' });
   });

   it('re-fires Fit and Assemble rather than cycling', () => {
      expect(resolveMapKeyAction('f', true, ctx())).toEqual({ type: 'fit' });
      expect(resolveMapKeyAction('a', true, ctx({ tool: 'assemble' }))).toEqual({ type: 'assemble' });
   });

   it('gates authoring keys (incl. cycling) behind Edit mode; Select + Fit stay live', () => {
      expect(resolveMapKeyAction('r', false, ctx({ tool: 'region', regionKind: 'rect' }))).toBeNull();
      expect(resolveMapKeyAction('m', false, ctx({ tool: 'measure' }))).toBeNull();
      expect(resolveMapKeyAction('v', false, ctx())).toEqual({ type: 'setTool', tool: 'select' });
      expect(resolveMapKeyAction('f', false, ctx())).toEqual({ type: 'fit' });
   });
});
