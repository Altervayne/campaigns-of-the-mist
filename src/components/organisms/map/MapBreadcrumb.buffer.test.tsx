// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { MapBreadcrumb } from './MapBreadcrumb';
import { listBufferedEdits } from '@/lib/save/bufferedEdits';
import { useMapStore } from '@/lib/stores/mapStore';

/* The open rename field commits what was typed, never a name it is only behind. */

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const initial = useMapStore.getState();
const rename = vi.fn(async () => {});
const showName = (name: string) => act(() => useMapStore.setState({ nav: { trail: [{ id: 'm1', name, lineageRootId: 'm1' }], currentNodeId: 'm1' } }));
const commitAll = () => act(() => listBufferedEdits().forEach((commit) => commit()));

beforeEach(() => {
   useMapStore.setState({ actions: { ...initial.actions, rename } });
   showName('Harbour');
});

afterEach(() => {
   cleanup();
   vi.clearAllMocks();
   useMapStore.setState(initial, true);
});

describe('MapBreadcrumb', () => {
   it('commits a typed name and leaves the field open', () => {
      render(<MapBreadcrumb />);
      fireEvent.click(screen.getByText('Harbour'));
      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Docks' } });
      commitAll();
      expect(rename).toHaveBeenCalledExactlyOnceWith('Docks');
      expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Docks');
   });

   it('does not write back a name changed elsewhere while the field is open', () => {
      render(<MapBreadcrumb />);
      fireEvent.click(screen.getByText('Harbour'));
      showName('Quay');
      commitAll();
      fireEvent.blur(screen.getByRole('textbox'));
      expect(rename).not.toHaveBeenCalled();
   });
});
