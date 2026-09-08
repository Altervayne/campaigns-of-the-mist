// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// -- Component Imports --
import { CrossfadeReveal } from './CrossfadeReveal';

/*
 * The crossfade holds a placeholder until `ready`, then mounts the children. Children mount ONLY once ready,
 * so a not-yet-settled reveal never runs their work early - the load-bearing contract for the folder counts.
 */

// framer-motion's useReducedMotion reads matchMedia, absent in jsdom.
beforeAll(() => {
   window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
   })) as unknown as typeof window.matchMedia;
});

afterEach(cleanup);

describe('CrossfadeReveal', () => {
   it('shows the placeholder and withholds the children while not ready', () => {
      render(
         <CrossfadeReveal ready={false} placeholder={<span>placeholder</span>}>
            <span>content</span>
         </CrossfadeReveal>,
      );

      expect(screen.getByText('placeholder')).toBeTruthy();
      expect(screen.queryByText('content')).toBeNull();
   });

   it('mounts the children once ready', () => {
      render(
         <CrossfadeReveal ready placeholder={<span>placeholder</span>}>
            <span>content</span>
         </CrossfadeReveal>,
      );

      expect(screen.getByText('content')).toBeTruthy();
   });
});
