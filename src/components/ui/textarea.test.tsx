// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// -- Component Imports --
import { Textarea } from './textarea';

afterEach(cleanup);

describe('Textarea', () => {
   it('is left alone by the scrollbar library, which would turn its scrolling off', () => {
      const { container } = render(<Textarea defaultValue="text" />);
      const field = container.querySelector('textarea')!;
      expect(field.hasAttribute('data-overlayscrollbars')).toBe(false);
      expect(field.querySelector('div')).toBeNull();
   });

   it('forwards its ref to the field', () => {
      let node: HTMLTextAreaElement | null = null;
      render(<Textarea ref={(el) => { if (el) node = el; }} />);
      expect(node).toBeInstanceOf(HTMLTextAreaElement);
   });
});
