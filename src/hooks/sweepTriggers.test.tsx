// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';

// -- Type Imports --
import type { MapNode } from '@/lib/types/map';

/* When each trigger runs the sweeps of stored files, in which order, and what one failing does to the others. */

const SWEEPS = ['images', 'pdfs', 'maps', 'tiles'] as const;
type SweepName = (typeof SWEEPS)[number];

const { toast, log, run, warranted, evict, evictWarranted } = vi.hoisted(() => {
   const log: string[] = [];
   const perSweep = <T,>(make: (name: string) => T) => ({ images: make('images'), pdfs: make('pdfs'), maps: make('maps'), tiles: make('tiles') });
   return {
      toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
      log,
      run: perSweep(() => vi.fn()),
      warranted: perSweep(() => vi.fn()),
      evict: vi.fn(),
      evictWarranted: vi.fn(),
   };
});
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => {
   const t = (key: string, options?: unknown) => (options ? { key, options } : key);
   return { useTranslation: () => ({ t }), initReactI18next: { type: '3rdParty', init: () => {} } };
});
vi.mock('@/lib/assets/assetGarbageCollector', async (original) => ({
   ...(await original<typeof import('@/lib/assets/assetGarbageCollector')>()), runSweep: run.images, isPeriodicSweepWarranted: warranted.images,
}));
vi.mock('@/lib/pdf/pdfGarbageCollector', () => ({ runPdfSweep: run.pdfs, isPeriodicPdfSweepWarranted: warranted.pdfs }));
vi.mock('@/lib/maps/mapGarbageCollector', () => ({ runMapSweep: run.maps, isPeriodicMapSweepWarranted: warranted.maps }));
vi.mock('@/lib/maps/mapTileGarbageCollector', () => ({ runMapTileSweep: run.tiles, isPeriodicMapTileSweepWarranted: warranted.tiles }));
vi.mock('@/lib/maps/mapTileEviction', () => ({ runMapTileEviction: evict, isMapTileEvictionWarranted: evictWarranted }));
vi.mock('@/lib/utils/idle', () => ({ runWhenIdle: (callback: () => void) => { callback(); return { cancel: () => {} }; } }));
vi.mock('@/lib/drawer/runDrawerMigration', async (original) => ({ ...(await original<object>()), runDrawerMigrationIfNeeded: async () => 'skipped' }));
vi.mock('@/lib/character/runCharacterMigration', async (original) => ({ ...(await original<object>()), runCharacterMigrationIfNeeded: async () => 'skipped' }));
vi.mock('@/components/organisms/dialogs/LegacyDataDialog', () => ({ LegacyDataDialog: () => null }));
vi.mock('@/components/organisms/dialogs/MigrationNoticeDialog', () => ({ MigrationNoticeDialog: () => null }));
vi.mock('@/components/mobile/onboarding/MobileOnboarding', () => ({ default: () => null }));
vi.mock('@/components/organisms/onboarding/DesktopOnboarding', () => ({ default: () => null }));
vi.mock('@/components/organisms/tutorial/TutorialRunner', () => ({ default: () => null }));

// -- Local Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { AppStartManagerProvider } from '@/components/providers/AppStartManager';
import { PERIODIC_INTERVAL_MS } from '@/lib/assets/assetGarbageCollector';
import { useMapStore } from '@/lib/stores/mapStore';
import { useAssetGarbageCollection } from './useAssetGarbageCollection';
import { useDataSettingsActions } from './useDataSettingsActions';

const hasMaps = hasItemFeature('MAP');
/** The sweeps of the version under test, in order, and the eviction that ends them. */
const PRESENT = SWEEPS.filter((name) => hasMaps || name === 'images' || name === 'pdfs');
const EVICTION = hasMaps ? ['evict'] : [];

const NOTHING = { deleted: 0, reclaimedBytes: 0 };
const MB = 1024 * 1024;
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
const showMap = (imageAssetHash: string | null) => useMapStore.setState({ map: imageAssetHash ? ({ id: 'm1', imageAssetHash } as MapNode) : null });

/** Makes a sweep wait. Returns what lets it finish. */
function hold(name: SweepName): () => Promise<void> {
   let release = () => {};
   run[name].mockImplementationOnce(() => {
      log.push(name);
      return new Promise((resolve) => { release = () => resolve(NOTHING); });
   });
   return async () => { release(); await settle(); };
}

const fail = (name: SweepName) => run[name].mockImplementationOnce(async () => { log.push(name); throw new Error(name); });

beforeEach(() => {
   vi.clearAllMocks();
   log.length = 0;
   for (const name of SWEEPS) {
      run[name].mockImplementation(async () => { log.push(name); return NOTHING; });
      warranted[name].mockImplementation(async () => { log.push(`${name}?`); return true; });
   }
   evict.mockImplementation(async () => { log.push('evict'); return NOTHING; });
   evictWarranted.mockImplementation(async () => { log.push('evict?'); return true; });
   showMap('open');
});
afterEach(() => {
   cleanup();
   showMap(null);
});

describe('startup', () => {
   const start = async () => { render(<AppStartManagerProvider>{null}</AppStartManagerProvider>); await settle(); };

   it.runIf(hasMaps)('starts every sweep at once and evicts after the tile sweep alone, sparing no map', async () => {
      const release = Object.fromEntries(SWEEPS.map((name) => [name, hold(name)]));
      await start();
      expect(log).toEqual(['images', 'pdfs', 'maps', 'tiles']);
      await release.tiles();
      expect(log).toEqual(['images', 'pdfs', 'maps', 'tiles', 'evict']);
      expect(evict.mock.calls[0][0]).toBe('startup');
      expect(evict.mock.calls[0][1] ?? null).toBeNull();
      for (const name of SWEEPS) expect(run[name]).toHaveBeenCalledExactlyOnceWith('startup');
      for (const name of SWEEPS) await release[name]();
      expect(evict).toHaveBeenCalledTimes(1);
      expect(evictWarranted).not.toHaveBeenCalled();
   });

   it.each(PRESENT)('goes on when the sweep of %s fails', async (failed) => {
      fail(failed);
      await start();
      expect(log).toEqual([...PRESENT, ...(failed === 'tiles' ? [] : EVICTION)]);
   });

   it.runIf(hasMaps)('survives a failed eviction', async () => {
      evict.mockRejectedValueOnce(new Error('evict'));
      await start();
      expect(log).toEqual(['images', 'pdfs', 'maps', 'tiles']);
   });
});

describe('the periodic tick', () => {
   /** Mounts the hook and returns its tick. */
   function mount(): () => Promise<void> {
      const setInterval = vi.spyOn(window, 'setInterval').mockReturnValue(0 as never);
      renderHook(() => useAssetGarbageCollection());
      const [tick] = setInterval.mock.calls.find(([, delay]) => delay === PERIODIC_INTERVAL_MS)!;
      setInterval.mockRestore();
      return async () => { (tick as () => void)(); await settle(); };
   }

   it('runs one sweep after another and evicts last', async () => {
      await mount()();
      expect(log).toEqual([...PRESENT, ...EVICTION].flatMap((name) => [`${name}?`, name]));
      for (const name of PRESENT) expect(run[name]).toHaveBeenCalledExactlyOnceWith('periodic');
   });

   it.runIf(hasMaps)('waits for a sweep before looking at the next, and spares the map open at the end', async () => {
      const release = hold('maps');
      await mount()();
      expect(log.at(-1)).toBe('maps');
      showMap('opened-since');
      await release();
      expect(log.at(-1)).toBe('evict');
      expect(evict).toHaveBeenCalledExactlyOnceWith('periodic', 'opened-since');
   });

   it('runs only what is warranted', async () => {
      const tick = mount();
      for (const skipped of PRESENT) {
         log.length = 0;
         warranted[skipped].mockResolvedValueOnce(false);
         await tick();
         expect(log.filter((entry) => !entry.endsWith('?'))).toEqual([...PRESENT.filter((name) => name !== skipped), ...EVICTION]);
      }
      log.length = 0;
      evictWarranted.mockResolvedValueOnce(false);
      await tick();
      expect(log).not.toContain('evict');
   });

   it('stops at a failure and starts over on the next tick', async () => {
      const tick = mount();
      fail('pdfs');
      await tick();
      expect(log).toEqual(['images?', 'images', 'pdfs?', 'pdfs']);
      log.length = 0;
      await tick();
      expect(log).toHaveLength(2 * [...PRESENT, ...EVICTION].length);
   });
});

describe('the manual reclaim', () => {
   const reclaim = async () => {
      const { result } = renderHook(() => useDataSettingsActions());
      await act(async () => { await result.current.handleReclaimImageSpace(); });
      return result;
   };

   it.runIf(hasMaps)('starts every sweep at once and evicts after all of them, sparing the open map', async () => {
      const release = Object.fromEntries(SWEEPS.map((name) => [name, hold(name)]));
      const { result } = renderHook(() => useDataSettingsActions());
      act(() => void result.current.handleReclaimImageSpace());
      await settle();
      expect(log).toEqual(['images', 'pdfs', 'maps', 'tiles']);
      expect(result.current.isReclaiming).toBe(true);
      for (const name of ['tiles', 'maps', 'pdfs'] as const) await release[name]();
      expect(evict).not.toHaveBeenCalled();
      showMap('opened-since');
      await release.images();
      expect(evict).toHaveBeenCalledExactlyOnceWith('manual', 'opened-since');
      expect(evictWarranted).not.toHaveBeenCalled();
      for (const name of SWEEPS) expect(run[name]).toHaveBeenCalledExactlyOnceWith('manual');
      expect(result.current.isReclaiming).toBe(false);
      expect(toast.success).toHaveBeenCalledExactlyOnceWith('SettingsDialog.storage.nothing');
   });

   it.runIf(hasMaps)('adds up every sweep and the eviction', async () => {
      SWEEPS.forEach((name, index) => run[name].mockResolvedValueOnce({ deleted: 10 ** index, reclaimedBytes: 10 ** index * MB }));
      evict.mockResolvedValueOnce({ deleted: 10_000, reclaimedBytes: 10_000 * MB });
      await reclaim();
      expect(toast.success).toHaveBeenCalledExactlyOnceWith({ key: 'SettingsDialog.storage.reclaimed', options: { count: 11_111, mb: '11111.0' } });
   });

   it.each(PRESENT)('says it failed and evicts nothing when the sweep of %s fails', async (failed) => {
      fail(failed);
      const result = await reclaim();
      expect(toast.error).toHaveBeenCalledExactlyOnceWith('SettingsDialog.storage.failed');
      expect(toast.success).not.toHaveBeenCalled();
      expect(evict).not.toHaveBeenCalled();
      expect(result.current.isReclaiming).toBe(false);
   });
});
