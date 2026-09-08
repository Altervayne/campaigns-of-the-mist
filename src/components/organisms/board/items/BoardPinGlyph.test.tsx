// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// -- Subject Imports --
import { BoardPinGlyph } from './BoardPinGlyph';
import { PIN_STYLES } from '@/lib/board/pinStyles';

/*
 * Every style must render a glyph: the classic ball is a CSS dome (a div), every other style is an SVG.
 * This guards the switch's exhaustiveness - a new key with no case would render nothing.
 */

afterEach(cleanup);

describe('BoardPinGlyph', () => {
   it('renders a domed div for the ball and an SVG for every other style', () => {
      for (const style of PIN_STYLES) {
         const { container } = render(<BoardPinGlyph style={style} color="#ef4444" />);
         if (style === 'ball') {
            expect(container.querySelector('div')).not.toBeNull();
            expect(container.querySelector('svg')).toBeNull();
         } else {
            expect(container.querySelector('svg')).not.toBeNull();
         }
         cleanup();
      }
   });
});
