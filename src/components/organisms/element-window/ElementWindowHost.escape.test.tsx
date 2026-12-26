// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';

/*
 * Runs the real window package. Escape closes the one window whose DOM contains the event target, leaves layers
 * portaled out of the window alone, and does nothing when focus is outside every window.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/elementWindow/useCanHostElementWindows', () => ({ useCanHostElementWindows: () => true }));

import { ElementWindowHost } from './ElementWindowHost';
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

const drawer = (itemId: string) => ({ kind: 'drawerItem', itemId }) as const;
const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

/** The close button of the element window titled `label`. */
const inner = (label: string) => screen.getByRole('dialog', { name: label }).querySelector('button')!;

function openTwo() {
   const { open } = useElementWindowStore.getState().actions;
   act(() => {
      open(drawer('a'), { label: 'A' });
      open(drawer('b'), { label: 'B' });
   });
}

beforeEach(() => {
   useElementWindowStore.setState({ windows: [], activeKey: null, flashNonces: {}, undoTargets: {} });
});

afterEach(() => {
   cleanup();
   document.body.innerHTML = '';
});

describe('ElementWindowHost Escape', () => {
   it('closes only the window containing the target', () => {
      render(<ElementWindowHost />);
      openTwo();
      fireEvent.keyDown(inner('A'), { key: 'Escape' });
      expect(keys()).toEqual(['drawerItem:b']);
   });

   it('leaves an open board window alone, which closes on an Escape outside every window', () => {
      const boardWindowClose = vi.fn();
      render(
         <>
            <ElementWindowHost />
            <BoardFloatingWindow initialScreen={{ x: 0, y: 0 }} width={300} title="Board" onClose={boardWindowClose}>body</BoardFloatingWindow>
         </>,
      );
      openTwo();
      fireEvent.keyDown(inner('A'), { key: 'Escape' });
      expect(keys()).toEqual(['drawerItem:b']);
      expect(boardWindowClose).not.toHaveBeenCalled();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(keys()).toEqual(['drawerItem:b']);
      expect(boardWindowClose).toHaveBeenCalledTimes(1);
   });

   it('does nothing for an Escape from a layer outside the window DOM', () => {
      render(<ElementWindowHost />);
      openTwo();
      const popover = document.createElement('div');
      document.body.appendChild(popover);
      fireEvent.keyDown(popover, { key: 'Escape' });
      expect(keys()).toEqual(['drawerItem:a', 'drawerItem:b']);
   });

   it('does nothing with no window focused', () => {
      render(<ElementWindowHost />);
      openTwo();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(keys()).toEqual(['drawerItem:a', 'drawerItem:b']);
   });

   it('leaves a window alone when a layer inside already handled the Escape', () => {
      render(<ElementWindowHost />);
      openTwo();
      const target = inner('A');
      const handled = (event: Event) => event.preventDefault();
      document.addEventListener('keydown', handled, true);
      fireEvent.keyDown(target, { key: 'Escape' });
      document.removeEventListener('keydown', handled, true);
      expect(keys()).toEqual(['drawerItem:a', 'drawerItem:b']);
   });

   it('ignores keys other than Escape', () => {
      render(<ElementWindowHost />);
      openTwo();
      fireEvent.keyDown(inner('A'), { key: 'Enter' });
      expect(keys()).toEqual(['drawerItem:a', 'drawerItem:b']);
   });
});

describe('ElementWindowHost focus tracking', () => {
   it('clears the mark of a window that was opened but never touched', () => {
      render(<ElementWindowHost />);
      openTwo();
      expect(useElementWindowStore.getState().activeKey).toBe('drawerItem:b');
      fireEvent.pointerDown(document.body);
      expect(useElementWindowStore.getState().activeKey).toBeNull();
   });

   it('clears the mark of an open window brought back from elsewhere in the app', () => {
      render(<ElementWindowHost />);
      openTwo();
      fireEvent.pointerDown(document.body);
      act(() => { useElementWindowStore.getState().actions.open(drawer('a'), { label: 'A' }); });
      expect(useElementWindowStore.getState().activeKey).toBe('drawerItem:a');
      fireEvent.pointerDown(document.body);
      expect(useElementWindowStore.getState().activeKey).toBeNull();
   });

   it('marks a window active on pointer-down inside it and clears outside', () => {
      render(<ElementWindowHost />);
      openTwo();
      fireEvent.pointerDown(inner('A'));
      expect(useElementWindowStore.getState().activeKey).toBe('drawerItem:a');
      fireEvent.pointerDown(document.body);
      expect(useElementWindowStore.getState().activeKey).toBeNull();
   });

   it('renders one window per entry', () => {
      const { getAllByRole } = render(<ElementWindowHost />);
      openTwo();
      expect(getAllByRole('dialog')).toHaveLength(2);
   });
});
