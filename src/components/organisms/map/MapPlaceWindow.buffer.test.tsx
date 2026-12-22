// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MapPin } from 'lucide-react';

// -- Type Imports --
import type { ReactNode } from 'react';

/* The name and description of a place commit on blur; a save of everything commits the one being typed in. */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/organisms/board/windows/BoardFloatingWindow', () => ({
   BoardFloatingWindow: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/molecules/tags/TagPicker', () => ({ TagPicker: () => null }));

// -- Local Imports --
import { MapPlaceWindow } from './MapPlaceWindow';
import { listBufferedEdits } from '@/lib/save/bufferedEdits';

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const onRename = vi.fn();
const onEditBody = vi.fn();
const place = (name: string) => (
   <MapPlaceWindow
      placeId="p1" name={name} body="Old notes" coverAssetHash={undefined} headerIcon={MapPin} headerColor={undefined}
      clipRect={{ left: 0, top: 0, width: 800, height: 600 } as never} initialScreen={{ x: 0, y: 0 }} cascadeIndex={0} zIndex={1} onFocus={() => {}}
      initialEditing untitledLabel="Untitled" deleteLabel="Delete" onClose={() => {}} onDelete={() => {}} onRename={onRename} onEditBody={onEditBody}
      onSetCover={() => {}} onRemoveCover={() => {}} actionSlot={null} persistKey="poi"
   />
);
const commitAll = () => listBufferedEdits().forEach((commit) => commit());

afterEach(() => {
   cleanup();
   vi.clearAllMocks();
});

describe('MapPlaceWindow', () => {
   it('commits the field being typed in, and leaves it focused', () => {
      render(place('Pier'));
      const body = screen.getByPlaceholderText('MapView.place.descriptionPlaceholder');
      body.focus();
      fireEvent.change(body, { target: { value: 'New notes' } });
      commitAll();
      expect(onEditBody).toHaveBeenCalledExactlyOnceWith('New notes');
      expect(onRename).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(body);
   });

   it('does not write back a name changed elsewhere', () => {
      const { rerender } = render(place('Pier'));
      rerender(place('Dock'));
      commitAll();
      expect(onRename).not.toHaveBeenCalled();
   });

   it('does not write back a focused name that was not edited, or was edited before the change elsewhere', () => {
      const { rerender } = render(place('Pier'));
      const name = screen.getByPlaceholderText('MapView.place.namePlaceholder');
      name.focus();
      rerender(place('Dock'));
      commitAll();
      fireEvent.blur(name);
      expect(onRename).not.toHaveBeenCalled();

      fireEvent.change(name, { target: { value: 'Quay' } });
      commitAll();
      expect(onRename).toHaveBeenCalledExactlyOnceWith('Quay');
      rerender(place('Quay'));
      rerender(place('Wharf'));
      commitAll();
      expect(onRename).toHaveBeenCalledOnce();
   });

   it('keeps a name typed while its earlier commit is on its way', () => {
      const { rerender } = render(place('Pier'));
      const name = screen.getByPlaceholderText('MapView.place.namePlaceholder');
      fireEvent.change(name, { target: { value: 'Qu' } });
      commitAll();
      fireEvent.change(name, { target: { value: 'Quay' } });
      rerender(place('Qu'));
      commitAll();
      expect(onRename.mock.calls).toEqual([['Qu'], ['Quay']]);
   });
});
