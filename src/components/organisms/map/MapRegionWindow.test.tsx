// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { MapRegion } from '@/lib/types/map';

/*
 * The region window's action slot must never be an enabled Enter that no-ops. A broken link can't be entered, so
 * in edit it routes to the repair flow and in read-only view it disables Enter; a healthy region keeps Enter.
 */

const mocks = vi.hoisted(() => ({
   enterRegion: vi.fn(),
   requestRegionOp: vi.fn(),
   brokenLinkRegionIds: [] as string[],
   editable: true,
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// Render only the action slot; the shared window chrome is out of scope for this gating test.
vi.mock('./MapPlaceWindow', () => ({
   MapPlaceWindow: ({ actionSlot }: { actionSlot: ReactNode }) => <div>{actionSlot}</div>,
}));
vi.mock('./MapRegionEditExtras', () => ({ MapRegionAppearance: () => null, MapRegionTextureExtras: () => null }));
vi.mock('./MapRegionSubAreaSection', () => ({ MapRegionSubAreaEdit: () => null, MapRegionSubAreaView: () => null }));
vi.mock('@/lib/maps/regionGeometry', () => ({
   regionCentroidWorld: () => ({ x: 0, y: 0 }),
   regionWorldAABB: () => ({ x: 0, y: 0, width: 10, height: 10 }),
}));
vi.mock('@/lib/stores/mapStore', () => ({
   useMapStore: (selector: (s: { brokenLinkRegionIds: string[] }) => unknown) => selector({ brokenLinkRegionIds: mocks.brokenLinkRegionIds }),
   useMapActions: () => ({
      closePlace: vi.fn(),
      deleteRegion: vi.fn(),
      updateRegionDetail: vi.fn(),
      enterRegion: mocks.enterRegion,
      requestRegionOp: mocks.requestRegionOp,
   }),
   useMapEditable: () => mocks.editable,
}));

import { MapRegionWindow } from './MapRegionWindow';

const region = { id: 'r1', label: 'Ruined Gate', body: '', target: { kind: 'link', mapId: 'gone' } } as unknown as MapRegion;

const props = {
   region,
   clipRect: { left: 0, top: 0, width: 800, height: 600 },
   viewport: { x: 0, y: 0, zoom: 1 },
   cascadeIndex: 0,
   zIndex: 1,
   onFocus: () => {},
};

afterEach(() => {
   cleanup();
   mocks.enterRegion.mockClear();
   mocks.requestRegionOp.mockClear();
   mocks.brokenLinkRegionIds = [];
   mocks.editable = true;
});

describe('MapRegionWindow broken-link action gating', () => {
   it('routes a broken link to the repair flow in edit mode (no dead Enter)', () => {
      mocks.brokenLinkRegionIds = ['r1'];
      mocks.editable = true;
      render(<MapRegionWindow {...props} />);

      fireEvent.click(screen.getByRole('button', { name: 'MapView.subArea.fixBroken' }));
      expect(mocks.requestRegionOp).toHaveBeenCalledWith('link', 'r1');
      expect(mocks.enterRegion).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: 'MapView.region.enter' })).toBeNull();
   });

   it('disables Enter for a broken link in view mode (never a silent no-op)', () => {
      mocks.brokenLinkRegionIds = ['r1'];
      mocks.editable = false;
      render(<MapRegionWindow {...props} />);

      const button = screen.getByRole('button', { name: 'MapView.region.enter' }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      fireEvent.click(button);
      expect(mocks.enterRegion).not.toHaveBeenCalled();
   });

   it('keeps Enter working for a healthy region', () => {
      mocks.brokenLinkRegionIds = [];
      render(<MapRegionWindow {...props} />);

      fireEvent.click(screen.getByRole('button', { name: 'MapView.region.enter' }));
      expect(mocks.enterRegion).toHaveBeenCalledTimes(1);
   });
});
