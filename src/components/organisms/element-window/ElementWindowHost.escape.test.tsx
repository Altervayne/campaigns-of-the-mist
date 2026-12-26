// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';

// -- Type Imports --
import type { HTMLAttributes, ReactNode } from 'react';

/*
 * Escape belongs to the host: it closes the one window whose DOM contains the event target, leaves layers
 * portaled out of the window alone, and does nothing when focus is outside every window.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('react-pop-a-window', async (importOriginal) => ({
   ...(await importOriginal<typeof import('react-pop-a-window')>()),
   PopAWindow: (props: { title: string; rootProps: HTMLAttributes<HTMLDivElement>; children: ReactNode; onClose: () => void }) => (
      <div role="dialog" aria-label={props.title} {...props.rootProps}>
         <button type="button" data-testid={`inner-${props.title}`} onClick={props.onClose}>close</button>
         {props.children}
      </div>
   ),
}));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/hooks/elementWindow/useCanHostElementWindows', () => ({ useCanHostElementWindows: () => true }));

import { ElementWindowHost } from './ElementWindowHost';
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

const drawer = (itemId: string) => ({ kind: 'drawerItem', itemId }) as const;
const keys = () => useElementWindowStore.getState().windows.map((entry) => entry.key);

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
      const { getByTestId } = render(<ElementWindowHost />);
      openTwo();
      fireEvent.keyDown(getByTestId('inner-A'), { key: 'Escape' });
      expect(keys()).toEqual(['drawerItem:b']);
   });

   it('keeps a board or map window listener added later from also closing', () => {
      const { getByTestId } = render(<ElementWindowHost />);
      openTwo();
      const boardWindowClose = vi.fn();
      document.addEventListener('keydown', boardWindowClose);
      fireEvent.keyDown(getByTestId('inner-A'), { key: 'Escape' });
      document.removeEventListener('keydown', boardWindowClose);
      expect(keys()).toEqual(['drawerItem:b']);
      expect(boardWindowClose).not.toHaveBeenCalled();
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
      const { getByTestId } = render(<ElementWindowHost />);
      openTwo();
      const target = getByTestId('inner-A');
      const handled = (event: Event) => event.preventDefault();
      document.addEventListener('keydown', handled, true);
      fireEvent.keyDown(target, { key: 'Escape' });
      document.removeEventListener('keydown', handled, true);
      expect(keys()).toEqual(['drawerItem:a', 'drawerItem:b']);
   });

   it('ignores keys other than Escape', () => {
      const { getByTestId } = render(<ElementWindowHost />);
      openTwo();
      fireEvent.keyDown(getByTestId('inner-A'), { key: 'Enter' });
      expect(keys()).toEqual(['drawerItem:a', 'drawerItem:b']);
   });
});

describe('ElementWindowHost focus tracking', () => {
   it('marks a window active on pointer-down inside it and clears outside', () => {
      const { getByTestId } = render(<ElementWindowHost />);
      openTwo();
      fireEvent.pointerDown(getByTestId('inner-A'));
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
