// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

// -- Type Imports --
import type { CSSProperties, ReactNode } from 'react';

/*
 * The adapter's variant props reach the package as expected: a fixed-size window ignores a remembered size,
 * cannot be resized and follows its size prop, and board windows default to z 40.
 */

interface CapturedProps {
   initialSize: { width: number; height: number };
   size?: { width: number; height: number };
   minSize: { width: number; height: number };
   maxSize: { width: number; height: number };
   resizable: boolean;
   initialPosition: { left: number; top: number };
   className: string;
   style: CSSProperties;
   classNames: { title?: string };
   escapeCloses: boolean;
   onGeometryCommit?: (geometry: { width: number; height: number }) => void;
   headerActions?: ReactNode;
}

const mocks = vi.hoisted(() => ({ captured: null as unknown }));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('react-pop-a-window', async (importOriginal) => ({
   ...(await importOriginal<typeof import('react-pop-a-window')>()),
   PopAWindow: (props: CapturedProps & { children: ReactNode }) => {
      mocks.captured = props;
      return <div>{props.headerActions}{props.children}</div>;
   },
}));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { BoardFloatingWindow, BOARD_WINDOW_Z } from './BoardFloatingWindow';
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';

const captured = () => mocks.captured as CapturedProps;

const base = {
   initialScreen: { x: 100, y: 100 },
   clipRect: { left: 0, top: 0, width: 1000, height: 800 },
   width: 384,
   title: 'Window',
   onClose: () => {},
};

beforeEach(() => {
   useAppSettingsStore.setState({ windowSizes: { kind: { width: 600, height: 700 } } });
});

afterEach(() => {
   cleanup();
   useAppSettingsStore.setState({ windowSizes: {} });
});

describe('BoardFloatingWindow', () => {
   it('restores a remembered size for a resizable window', () => {
      render(<BoardFloatingWindow {...base} persistKey="kind">body</BoardFloatingWindow>);
      expect(captured().initialSize).toEqual({ width: 600, height: 700 });
      expect(captured().onGeometryCommit).toBeTypeOf('function');
   });

   it('keeps the remembered size when the window only opens or moves, and saves a resize', () => {
      const remembered = () => useAppSettingsStore.getState().windowSizes.kind;
      render(<BoardFloatingWindow {...base} persistKey="kind">body</BoardFloatingWindow>);
      act(() => captured().onGeometryCommit?.({ width: 476, height: 376 }));
      act(() => captured().onGeometryCommit?.({ width: 476, height: 376 }));
      expect(remembered()).toEqual({ width: 600, height: 700 });
      act(() => captured().onGeometryCommit?.({ width: 450, height: 376 }));
      expect(remembered()).toEqual({ width: 450, height: 376 });
   });

   it('pins a fixed-size window to its size, ignoring a stored size and persistence', () => {
      const fixedSize = { width: 274, height: 660 };
      render(<BoardFloatingWindow {...base} persistKey="kind" fixedSize={fixedSize}>body</BoardFloatingWindow>);
      expect(captured().initialSize).toEqual(fixedSize);
      expect(captured().resizable).toBe(false);
      expect(captured().onGeometryCommit).toBeUndefined();
   });

   it('drives a fixed-size window from the prop, so a new size reaches the package', () => {
      const { rerender } = render(<BoardFloatingWindow {...base} fixedSize={{ width: 274, height: 660 }}>body</BoardFloatingWindow>);
      expect(captured().size).toEqual({ width: 274, height: 660 });
      rerender(<BoardFloatingWindow {...base} fixedSize={{ width: 528, height: 660 }}>body</BoardFloatingWindow>);
      expect(captured().size).toEqual({ width: 528, height: 660 });
   });

   it('opens fully inside a surface that does not start at the screen corner', () => {
      const clipRect = { left: 240, top: 60, width: 900, height: 700 };
      const fixedSize = { width: 300, height: 400 };
      render(<BoardFloatingWindow {...base} clipRect={clipRect} fixedSize={fixedSize} initialScreen={{ x: 0, y: 0 }}>body</BoardFloatingWindow>);
      expect(captured().initialPosition).toEqual({ left: 256, top: 76 });
      cleanup();
      render(<BoardFloatingWindow {...base} clipRect={clipRect} fixedSize={fixedSize} initialScreen={{ x: 5000, y: 5000 }}>body</BoardFloatingWindow>);
      expect(captured().initialPosition).toEqual({ left: 824, top: 344 });
   });

   it('leaves a resizable window uncontrolled', () => {
      render(<BoardFloatingWindow {...base}>body</BoardFloatingWindow>);
      expect(captured().resizable).toBe(true);
      expect(captured().size).toBeUndefined();
   });

   it('applies a minSize override to the resize floor', () => {
      render(<BoardFloatingWindow {...base} minSize={{ width: 240, height: 160 }}>body</BoardFloatingWindow>);
      expect(captured().minSize).toEqual({ width: 240, height: 160 });
   });

   it('defaults to z 40 and Escape closing', () => {
      render(<BoardFloatingWindow {...base}>body</BoardFloatingWindow>);
      expect(BOARD_WINDOW_Z).toBe(40);
      expect((captured().style as Record<string, string>)['--paw-z']).toBe('40');
      expect(captured().escapeCloses).toBe(true);
   });

   it('honors an explicit z-index and escapeCloses=false', () => {
      render(<BoardFloatingWindow {...base} zIndex={47} escapeCloses={false}>body</BoardFloatingWindow>);
      expect((captured().style as Record<string, string>)['--paw-z']).toBe('47');
      expect(captured().escapeCloses).toBe(false);
   });

   it('adds the title emphasis and shadow only when a focus state is set', () => {
      const { rerender } = render(<BoardFloatingWindow {...base}>body</BoardFloatingWindow>);
      const neutralShadow = (captured().style as Record<string, string>)['--paw-shadow'];
      expect(captured().classNames.title).toBeUndefined();

      rerender(<BoardFloatingWindow {...base} focusState="front">body</BoardFloatingWindow>);
      expect(captured().classNames.title).toContain('font-bold');
      expect((captured().style as Record<string, string>)['--paw-shadow']).not.toBe(neutralShadow);
   });

   it('plays the ring once per nonce', () => {
      const { rerender } = render(<BoardFloatingWindow {...base}>body</BoardFloatingWindow>);
      expect(captured().className).not.toContain('cotm-window-flash');
      rerender(<BoardFloatingWindow {...base} flash={1}>body</BoardFloatingWindow>);
      expect(captured().className).toContain('cotm-window-flash');
      expect(captured().className).not.toContain('cotm-window-flash-alt');
      rerender(<BoardFloatingWindow {...base} flash={2}>body</BoardFloatingWindow>);
      expect(captured().className).toContain('cotm-window-flash-alt');
   });
});
