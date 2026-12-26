// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Type Imports --
import type { ComponentProps, ReactNode } from 'react';

/*
 * The frame's contract: every chip carries an icon and a text label, Find in drawer shows only for
 * drawer-backed windows, the mode control kind follows the record kind, and loading disables the control.
 */

vi.mock('react-i18next', () => ({
   useTranslation: () => ({
      t: (key: string, options?: Record<string, string>) => (options?.name ? `${key}:${options.name}` : key),
   }),
}));
vi.mock('react-pop-a-window/styles.css', () => ({}));
vi.mock('react-pop-a-window', async (importOriginal) => ({
   ...(await importOriginal<typeof import('react-pop-a-window')>()),
   PopAWindow: (props: { icon?: ReactNode; title: string; headerActions?: ReactNode; children: ReactNode }) => (
      <div role="dialog">
         {props.icon}
         <span>{props.title}</span>
         {props.headerActions}
         {props.children}
      </div>
   ),
}));
vi.mock('@/components/ui/Scroller', () => ({
   Scroller: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

import { Bookmark } from 'lucide-react';
import { ElementWindowFrame } from './ElementWindowFrame';
import type { ElementWindowRecord } from './ElementWindowFrame';

afterEach(cleanup);

function renderFrame(props: Partial<ComponentProps<typeof ElementWindowFrame>> = {}) {
   return render(
      <ElementWindowFrame
         initialScreen={{ x: 100, y: 100 }}
         width={274}
         title="Wayfarer"
         kindIcon={Bookmark}
         record="live"
         owner={{ kind: 'sheet', name: 'Kael' }}
         onClose={() => {}}
         {...props}
      >
         <div>card</div>
      </ElementWindowFrame>,
   );
}

describe('ElementWindowFrame', () => {
   it('gives every chip an icon and a text label', () => {
      const records: ElementWindowRecord[] = ['live', 'saved', 'copy', 'sourceRemoved'];
      for (const record of records) {
         const { container, unmount } = renderFrame({ record, updated: true });
         const chips = container.querySelectorAll('span.rounded-full');
         expect(chips.length).toBe(2);
         for (const chip of chips) {
            expect(chip.querySelector('svg')).not.toBeNull();
            expect(chip.textContent?.trim()).toMatch(/^ElementWindow\.chip\./);
         }
         unmount();
      }
   });

   it('shows Find in drawer only for drawer-backed windows', () => {
      const onFind = vi.fn();
      renderFrame({ record: 'saved', owner: { kind: 'drawer', path: ['Threats'] }, onFindInDrawer: onFind });
      fireEvent.click(screen.getByText('Common.findInDrawer'));
      expect(onFind).toHaveBeenCalledOnce();
      cleanup();

      renderFrame({ record: 'live' });
      expect(screen.queryByText('Common.findInDrawer')).toBeNull();
   });

   it('renders the owner trail from the owner kind', () => {
      renderFrame({ owner: { kind: 'drawer', path: ['Threats', 'Fenland'] } });
      expect(screen.getByText('ElementWindow.owner.drawer')).toBeTruthy();
      expect(screen.getByText('Threats')).toBeTruthy();
      expect(screen.getByText('Fenland')).toBeTruthy();
      cleanup();

      renderFrame({ owner: { kind: 'board', name: 'Docks' } });
      expect(screen.getByText('ElementWindow.owner.board:Docks')).toBeTruthy();
   });

   it('picks the mode control from the record kind', () => {
      renderFrame({ record: 'live' });
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.edit' })).toBeTruthy();
      cleanup();

      renderFrame({ record: 'copy', modeActive: true });
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.doneEditing' })).toBeTruthy();
      cleanup();

      renderFrame({ record: 'saved' });
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.unlock' })).toBeTruthy();
      cleanup();

      renderFrame({ record: 'saved', modeActive: true });
      expect(screen.getByRole('button', { name: 'ElementWindow.mode.lock' })).toBeTruthy();
      cleanup();

      renderFrame({ record: 'sourceRemoved' });
      expect(screen.queryByRole('button', { name: /^ElementWindow\.mode\./ })).toBeNull();
   });

   it('toggles through the mode control', () => {
      const onToggle = vi.fn();
      renderFrame({ record: 'saved', onModeToggle: onToggle });
      fireEvent.click(screen.getByRole('button', { name: 'ElementWindow.mode.unlock' }));
      expect(onToggle).toHaveBeenCalledOnce();
   });

   it('disables the mode control and swaps the body while loading', () => {
      renderFrame({ record: 'saved', loading: true });
      const control = screen.getByRole('button', { name: 'ElementWindow.mode.unlock' }) as HTMLButtonElement;
      expect(control.disabled).toBe(true);
      expect(screen.queryByText('card')).toBeNull();
      expect(screen.getByRole('status')).toBeTruthy();
   });

   it('renders the body, banner and footer around the mat', () => {
      renderFrame({ banner: <div>banner</div>, footer: <div>footer</div> });
      expect(screen.getByText('card')).toBeTruthy();
      expect(screen.getByText('banner')).toBeTruthy();
      expect(screen.getByText('footer')).toBeTruthy();
   });
});
