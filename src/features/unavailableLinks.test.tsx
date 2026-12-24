// @vitest-environment jsdom

// -- Testing Imports --
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';

// -- Local Imports --
import { envelope, installRealBlobs } from '@/lib/keptFiles/keptFileFixtures';
import { keptRow, MAP_ROW, PDF_ROW, selectBuild, WORLD_ROW } from './unavailableFixtures';

// -- Type Imports --
import type { LinkTarget } from '@/lib/portals/linkTarget';
import type { PortalBoardContent } from '@/lib/types/board';
import type { Build } from './unavailableFixtures';

/* Links to what a build cannot open: alive, quieter, saying why, and never offered a relink. */

const { toast } = vi.hoisted(() => ({
   toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(() => 'loading'), dismiss: vi.fn() }),
}));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('react-i18next', () => ({
   useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
   initReactI18next: { type: '3rdParty', init: () => {} },
}));

/** Loads a fresh copy of the app over the list of `build`. */
async function loadApp(build: Build) {
   await selectBuild(build);
   return {
      ...(await import('@/components/molecules/markdown/InternalLinkChip')),
      ...(await import('@/components/organisms/board/items/BoardPortalItem')),
      ...(await import('@/components/organisms/navigator/NavigatorRow')),
      ...(await import('@/components/organisms/note/live/internalLinkWidget')),
      ...(await import('@/hooks/sidebar/sidebarFiles')),
      ...(await import('@/lib/drawer/drawerDatabase')),
      ...(await import('@/lib/portals/activateLinkTarget')),
      ...(await import('@/lib/portals/linkMetadata')),
   };
}
type App = Awaited<ReturnType<typeof loadApp>>;

const t = (key: string) => key;
const TOOLTIPS = { dead: 'dead', maps: 'no maps', pdfs: 'no pdfs', newer: 'newer' };
const MAP_LINK: LinkTarget = { kind: 'entity', entity: 'map', id: 'm1' };
const PDF_LINK: LinkTarget = { kind: 'entity', entity: 'pdf', id: 'p1' };
const element = (drawerItemId: string): LinkTarget => ({ kind: 'element', drawerItemId });

beforeAll(() => {
   vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
   vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
});
afterAll(() => {
   vi.doUnmock('@features');
   vi.doUnmock('@features/ui');
   vi.unstubAllGlobals();
});

describe.each([
   { build: 'web', link: MAP_LINK, reason: 'maps', elements: [[MAP_ROW, 'maps'], [WORLD_ROW, 'newer']] },
   { build: 'core', link: PDF_LINK, reason: 'pdfs', elements: [[PDF_ROW, 'pdfs'], [keptRow('WORLD', '9.0.0'), 'newer']] },
] as const)('a link to an absent feature in the $build build', ({ build, link, reason, elements }) => {
   let app: App;
   beforeAll(async () => { app = await loadApp(build); }, 120_000);
   beforeEach(async () => {
      vi.clearAllMocks();
      await Promise.all(app.drawerDatabase.tables.map((table) => table.clear()));
   });
   afterEach(cleanup);

   it('is alive, with its reason', async () => {
      expect(await app.loadLinkMetadata(link)).toMatchObject({ exists: true, unavailable: reason });
      for (const [item, why] of elements) {
         await app.drawerDatabase.items.put(item);
         expect(await app.loadLinkMetadata(element(item.id))).toMatchObject({ exists: true, unavailable: why, itemType: item.type });
      }
   });

   it('keeps its text on a quieter chip that offers no relink', async () => {
      const onRePoint = vi.fn();
      render(<app.InternalLinkChip target={link} href="x" headings={[]} authorLabel="Atlas" deadTooltip="dead" onRePoint={onRePoint}>Atlas</app.InternalLinkChip>);
      const chip = await waitFor(() => {
         const shown = screen.getByTitle(`Unavailable.${reason}`);
         return shown;
      });
      expect(chip.tagName).toBe('A');
      expect(chip.className).toContain(app.INTERNAL_LINK_CHIP_UNAVAILABLE);
      expect(chip.innerHTML).not.toContain('line-through');
   });

   it('does the same in the live editor', async () => {
      const widget = new app.InternalLinkWidget(link, 'Atlas', await app.loadLinkMetadata(link), TOOLTIPS);
      const chip = widget.toDOM();
      expect(chip.title).toBe(TOOLTIPS[reason]);
      expect(chip.className).toContain(app.INTERNAL_LINK_CHIP_UNAVAILABLE);
      expect(chip.innerHTML).not.toContain('line-through');
      expect(chip.textContent).toBe('Atlas');
   });

   it('leaves a portal its face, and no salvage strip', async () => {
      const slot = document.body.appendChild(document.createElement('div'));
      const content = { kind: 'portal', target: { kind: 'entity', entity: link.kind === 'entity' ? link.entity : 'pdf', id: link.kind === 'entity' ? link.id : '' }, style: { label: 'Atlas' } } as unknown as PortalBoardContent;
      render(
         <app.BoardPortalItem
            item={{ id: 'b1', width: 200, height: 80, content } as never} content={content} isSelected toolbarSlot={slot}
            onRequestEdit={vi.fn()} onRequestRelink={vi.fn()} onDelete={vi.fn()} onCacheName={vi.fn()}
         />,
      );
      await waitFor(() => expect(screen.getAllByTitle(`Unavailable.${reason}`).length).toBeGreaterThan(0));
      expect(screen.getByText('Atlas').className).not.toContain('line-through');
      expect(screen.queryByTitle('BoardView.portalRelink')).toBeNull();
      slot.remove();
   });

   it('says why on its Navigator row, with no re-point', async () => {
      const node = { instanceId: 'r', target: link, navKind: 'entity', label: 'Atlas', crawlable: true };
      render(
         <app.NavigatorRow
            node={node as never} depth={0} isExpanded={false} isLoading={false} isSelected={false} isCurrentLocation={false} isPulsing={false}
            onToggleExpand={vi.fn()} onSelect={vi.fn()} onActivate={vi.fn()} onPulseCanonical={vi.fn()} onRePoint={vi.fn()}
         />,
      );
      await waitFor(() => expect(screen.getByRole('treeitem').title).toBe(`Unavailable.${reason}`));
      expect(screen.queryByRole('button')).toBeNull();
   });

   it('toasts its reason when followed, and leaves no trail', async () => {
      const actions = { pushJourney: vi.fn(), setActiveTab: vi.fn() };
      await act(async () => {
         app.activateLinkTarget(link, { host: { kind: 'tab' }, actions: actions as never, t });
      });
      expect(toast).toHaveBeenCalledExactlyOnceWith(`Unavailable.${reason}`);
      expect(toast.error).not.toHaveBeenCalled();
      expect(actions.pushJourney).not.toHaveBeenCalled();
      expect(actions.setActiveTab).not.toHaveBeenCalled();
   });
});

describe('a link in the full build', () => {
   let app: App;
   beforeAll(async () => { app = await loadApp('full'); }, 120_000);

   it('carries no reason', async () => {
      await Promise.all(app.drawerDatabase.tables.map((table) => table.clear()));
      await app.drawerDatabase.items.bulkPut([MAP_ROW, PDF_ROW]);
      for (const target of [PDF_LINK, element(MAP_ROW.id), element(PDF_ROW.id)]) {
         expect(await app.loadLinkMetadata(target)).not.toHaveProperty('unavailable');
      }
   });
});

describe('opening a map file as a workspace without maps', () => {
   let app: App;
   beforeAll(async () => {
      installRealBlobs();
      app = await loadApp('web');
   }, 120_000);

   it('refuses it before anything is written, pointing to the Drawer', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await Promise.all(app.drawerDatabase.tables.map((table) => table.clear()));
      const hash = 'a'.repeat(64);
      const open = vi.fn();
      await app.openPickedFile(envelope({
         fileType: 'FULL_MAP',
         content: { rootId: 'm1', name: 'Atlas', maps: [], regions: [], pins: [] },
         mapAssets: { [hash]: { mimeType: 'image/webp', width: 8, height: 8, base64: btoa('image') } },
         assets: { [hash]: { mimeType: 'image/webp', base64: btoa('image') } },
      }, 'atlas.cotm'), { FULL_MAP: open }, t as never);
      expect(toast.error).toHaveBeenCalledExactlyOnceWith('Notifications.general.importFailedKeepInDrawer');
      expect(open).not.toHaveBeenCalled();
      for (const table of app.drawerDatabase.tables) expect(await table.count()).toBe(0);
   });
});
