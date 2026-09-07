// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Type Imports --
import type { ReactElement } from 'react';

/*
 * The extract/link toasts carry the Undo, so they must persist until acted on or dismissed (the default timeout
 * would lose a look-then-undo trip), and Extract's Open must NOT destroy the toast (it lives on the same toast).
 */

const toast = vi.hoisted(() => Object.assign(vi.fn(), { dismiss: vi.fn(), error: vi.fn(), success: vi.fn() }));

vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('i18next', () => ({ default: { t: (key: string) => key } }));

import { notifyRegionExtracted, notifyRegionLinked } from './mapExtractLinkToast';

afterEach(() => {
   cleanup();
   toast.mockClear();
   toast.dismiss.mockClear();
});

/** Renders the content the toast was created with (react-hot-toast hands the render-fn a toast instance). */
function renderContent(): void {
   const renderFn = toast.mock.calls[0][0] as (instance: { id: string }) => ReactElement;
   render(renderFn({ id: 'toast-1' }));
}

describe('map extract/link toasts', () => {
   it('extract toast persists and Open does not dismiss it, so Undo stays reachable', () => {
      const onOpen = vi.fn();
      const onUndo = vi.fn();
      notifyRegionExtracted('Sunless Citadel', onOpen, onUndo);

      expect((toast.mock.calls[0][1] as { duration: number }).duration).toBe(Infinity);

      renderContent();
      fireEvent.click(screen.getByRole('button', { name: 'MapView.subArea.open' }));
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(toast.dismiss).not.toHaveBeenCalled(); // Open leaves the toast (and its Undo) alive

      fireEvent.click(screen.getByRole('button', { name: 'Actions.undo' }));
      expect(onUndo).toHaveBeenCalledTimes(1);
      expect(toast.dismiss).toHaveBeenCalledWith('toast-1');
   });

   it('link toast persists and wires Undo', () => {
      const onUndo = vi.fn();
      notifyRegionLinked('Elsewhere', false, onUndo);

      expect((toast.mock.calls[0][1] as { duration: number }).duration).toBe(Infinity);

      renderContent();
      fireEvent.click(screen.getByRole('button', { name: 'Actions.undo' }));
      expect(onUndo).toHaveBeenCalledTimes(1);
      expect(toast.dismiss).toHaveBeenCalledWith('toast-1');
   });
});
