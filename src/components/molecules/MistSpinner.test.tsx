// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// -- Component Imports --
import { MistSpinner } from './MistSpinner';

/*
 * The bar variant's thin/fluid props are additive: the strip is the status element's first child. Default
 * callers keep the fixed height + min-width strip; the folder line opts into a thin, slot-filling bar.
 */

afterEach(cleanup);

const strip = () => screen.getByRole('status').firstElementChild as HTMLElement;

describe('MistSpinner bar', () => {
   it('keeps the fixed-height min-width strip by default', () => {
      render(<MistSpinner variant="bar" />);
      const el = strip();
      expect(el.className).toContain('h-9');
      expect(el.className).toContain('min-w-[220px]');
      expect(el.style.height).toBe('');
   });

   it('overrides the height with barHeight', () => {
      render(<MistSpinner variant="bar" barHeight={14} />);
      const el = strip();
      expect(el.style.height).toBe('14px');
      expect(el.className).not.toContain('h-9');
   });

   it('fills its slot when fluid', () => {
      render(<MistSpinner variant="bar" fluid />);
      const el = strip();
      expect(el.className).toContain('w-full');
      expect(el.className).not.toContain('min-w-[220px]');
   });
});
