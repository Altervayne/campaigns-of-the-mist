// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// -- Component Imports --
import { AnimatedDrawerItem } from './AnimatedDrawerItem';

/*
 * The enter/exit wrapper for one drawer item. Under normal motion it renders a framer motion.div in both
 * modes; under reduced motion it must fall back to a plain div so mount/unmount is instant.
 */

const reduceMotion = vi.hoisted(() => ({ value: false }));
vi.mock('framer-motion', async (importOriginal) => {
   const actual = await importOriginal<typeof import('framer-motion')>();
   return { ...actual, useReducedMotion: () => reduceMotion.value };
});

afterEach(() => {
   cleanup();
   reduceMotion.value = false;
});

describe('AnimatedDrawerItem', () => {
   it('renders its children in collapse mode', () => {
      render(<AnimatedDrawerItem mode="collapse"><span>content</span></AnimatedDrawerItem>);

      expect(screen.getByText('content')).toBeTruthy();
   });

   it('renders its children in fade mode', () => {
      render(<AnimatedDrawerItem mode="fade"><span>content</span></AnimatedDrawerItem>);

      expect(screen.getByText('content')).toBeTruthy();
   });

   it('renders a plain, non-motion div under reduced motion', () => {
      reduceMotion.value = true;
      const { container } = render(
         <AnimatedDrawerItem className="marker"><span>content</span></AnimatedDrawerItem>,
      );

      const wrapper = container.querySelector('div.marker');
      expect(wrapper).toBeTruthy();
      // A plain div carries no inline overflow style; the motion.div sets overflow for height clipping.
      expect((wrapper as HTMLElement).style.overflow).toBe('');
      expect(screen.getByText('content')).toBeTruthy();
   });
});
