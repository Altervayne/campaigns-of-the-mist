// @vitest-environment jsdom

// -- Library Imports --
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// -- Testing Imports --
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('react-hot-toast', () => ({ default: toast }));

// -- Local Imports --
import MobileSettingsData from '@/components/mobile/menu/MobileSettingsData';
import { drawerDatabase as db } from '@/lib/drawer/drawerDatabase';
import en from '../../../../../messages/en.json';
import { DataSettingsPane } from './DataSettingsPane';

/* What the data settings say while the cleanup of stored files is held, on both surfaces. */

const ONE = 'Cleanup is paused so nothing is lost: this version cannot read 1 item.';
const FIVE = 'Cleanup is paused so nothing is lost: this version cannot read 5 items.';
const putItem = (name: string) => db.items.put({ id: name, parentFolderId: 'root', order: 0, game: 'NEUTRAL', type: 'CLOCK', name, createdAt: 0, updatedAt: 0, content: {} } as never);
const reclaim = () => fireEvent.click(screen.getByText('Reclaim space'));

beforeAll(async () => {
   vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
   await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});
beforeEach(async () => {
   vi.clearAllMocks();
   await Promise.all(db.tables.map((table) => table.clear()));
});
afterEach(cleanup);

describe.each([
   ['the desktop pane', () => render(<DataSettingsPane />)],
   ['the phone screen', () => render(<MobileSettingsData onBack={() => {}} />)],
])('%s', (_label, open) => {
   it('shows the hold of the last sweep, with three names and a count', async () => {
      await db.meta.put({ key: 'assetsLastSwept', value: { at: 1, assetCount: 0, reason: 'startup', held: { count: 5, names: ['Ada', 'Bo', 'Heist'], others: 2 } } });
      open();
      expect(await screen.findByText(FIVE)).toBeTruthy();
      expect(screen.getByText('Ada, Bo, Heist and 2 more')).toBeTruthy();
   });

   it('says it instead of finding nothing to reclaim, and stops once a sweep goes through', async () => {
      await putItem('Doom clock');
      open();
      expect(screen.queryByText(ONE)).toBeNull();

      reclaim();
      expect(await screen.findByText(ONE)).toBeTruthy();
      expect(screen.getByText('Doom clock')).toBeTruthy();
      await waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith(ONE));
      expect(toast.success).not.toHaveBeenCalled();

      await db.items.clear();
      await waitFor(() => expect((screen.getByText('Reclaim space').closest('button') as HTMLButtonElement).disabled).toBe(false));
      reclaim();
      await waitFor(() => expect(screen.queryByText(ONE)).toBeNull());
      await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith('Nothing to reclaim.'));
      expect(toast).toHaveBeenCalledTimes(1);
   });
});
