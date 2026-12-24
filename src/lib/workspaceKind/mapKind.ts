// -- Store Imports --
import { activeEngineForRouting, useMapStore } from '@/lib/stores/mapStore';

// -- Repository Imports --
import { createMap, getMap } from '@/lib/maps/mapRepository';
import { loadMapLinkMetadata } from '@/lib/maps/mapLinkMetadata';
import { openMapTarget } from '@/lib/maps/openMapTarget';
import { deleteMapSubtree } from '@/lib/maps/mapCascade';
import { reconcileMapItemOnPark, reloadDrawerIfOpen, shouldWarnOnTransientMapClose } from '@/lib/maps/mapDrawerItem';
import { getMapItemIdMap } from '@/lib/drawer/drawerRepository';
import { checkUnsavedWork } from '@/lib/save/checkUnsavedWork';

// -- Utils Imports --
import { ACCEPT_ENTITY_IMPORT } from '@/lib/utils/fileAccept';

// -- Type Imports --
import type { WorkspaceKind } from './workspaceKind';

const mapState = () => useMapStore.getState();
const isResident = (id: string): boolean => mapState().activeMapId === id;

/** Clears the store when it holds `id`, which saves its camera, and forgets where the user had descended to. */
function dispose(id: string): void {
   if (isResident(id)) mapState().actions.point(null);
   mapState().actions.forgetMapNav(id);
}

/**
 * A map saves every edit as it is made, so a map in the drawer has nothing to lose. One that is not, asks when
 * it has content or an image is still being imported; only the active map can be importing.
 */
async function hasUnsavedMap(id: string): Promise<boolean> {
   if ((await getMapItemIdMap()).has(id)) return false;
   return shouldWarnOnTransientMapClose(id, isResident(id) && mapState().importing);
}

/**
 * Maps: a tab is keyed by the root of its tree, and one store holds the active map only, so `activate` is what
 * loads a map and a background tab has no instance. Edits write through as they are made, and only the camera
 * waits on a timer. A drawer item references the map's rows instead of copying them, so a saved map keeps its
 * rows when its tab closes.
 */
export const mapKind = {
   type: 'map',
   supportedOnMobile: false,
   mobileWeight: 1,
   linkTrail: 'afterOpen',
   importAccepts: ACCEPT_ENTITY_IMPORT,
   contributions: [
      { id: 'map.toggleEdit', capability: 'toggleEdit', icon: 'pencil', label: 'WorkspacePage.SidebarMenu.editMode', order: 1, section: 'mode', whenOff: { icon: 'eye', label: 'WorkspacePage.SidebarMenu.mapViewMode' }, tutorialAnchor: 'map-mode-toggle' },
      { id: 'map.save', capability: 'save', icon: 'save', label: 'WorkspacePage.SidebarMenu.saveMapToDrawer', order: 2, section: 'file' },
      { id: 'map.saveAs', capability: 'saveAs', icon: 'saveAll', label: 'WorkspacePage.SidebarMenu.saveMapToDrawerAs', order: 3, section: 'file' },
      { id: 'map.exportFile', capability: 'exportFile', icon: 'upload', label: 'WorkspacePage.SidebarMenu.exportMap', order: 4, section: 'file' },
      { id: 'map.importFile', capability: 'importFile', icon: 'download', label: 'WorkspacePage.SidebarMenu.importMap', order: 5, section: 'file' },
      { id: 'map.updateFromFile', capability: 'updateFromFile', icon: 'refresh', label: 'WorkspacePage.SidebarMenu.updateMap', order: 6, section: 'file' },
   ],

   create: async () => (await createMap()).id,
   open: async (id, show) => {
      const map = await getMap(id);
      if (map) show({ title: map.name });
   },
   findStored: async (id) => ((await getMap(id)) ? { reopen: (actions) => actions.openMapTab(id) } : null),

   // A link's id is a tree NODE, not the tab key: the open resolves the root, focuses its tab, then jumps.
   loadLinkMetadata: loadMapLinkMetadata,
   openLink: openMapTarget,

   hydrate: async (id) => (await getMap(id)) !== undefined,
   load: async () => {},
   ensureInstance: () => {},
   isLoaded: isResident,
   instanceIds: () => {
      const { activeMapId } = mapState();
      return activeMapId === null ? [] : [activeMapId];
   },
   activate: (id) => mapState().actions.point(id),
   // An active map answers even with no history or while its node loads, so undo never reaches a parked character.
   undoTarget: () =>
      mapState().activeMapId === null ? null : {
         canUndo: () => activeEngineForRouting()?.canUndo() ?? false,
         canRedo: () => activeEngineForRouting()?.canRedo() ?? false,
         undo: () => void mapState().actions.undo(),
         redo: () => void mapState().actions.redo(),
      },

   // The store's `map` is the displayed node, so a tab the user has descended in goes by the submap's name.
   readName: ({ id, title }) => (isResident(id) ? mapState().map?.name : title) ?? '',
   tabLabel: (id) => {
      const { map } = mapState();
      return isResident(id) && map ? { title: map.name, game: undefined } : null;
   },
   watchLabel: (onChange) =>
      useMapStore.subscribe(({ activeMapId, map }, prev) => {
         if (!activeMapId || !map) return; // nothing is loaded between two nodes
         // A viewport or scale patch swaps in a node with the same name.
         if (map.name === prev.map?.name && map.id === prev.map?.id) return;
         onChange(activeMapId, { title: map.name, game: undefined });
      }),
   isDirty: (id) => checkUnsavedWork(() => hasUnsavedMap(id)),

   markSaved: () => {},
   flush: (id) => mapState().actions.flush(id),
   dispose,
   close: async (id) => {
      dispose(id);
      try {
         if ((await getMapItemIdMap()).has(id)) {
            await reconcileMapItemOnPark(id);
         } else {
            await deleteMapSubtree(id);
            reloadDrawerIfOpen();
         }
      } catch (error) {
         console.error('Failed to park/discard closed map:', error);
      }
   },
   discard: async (id) => {
      dispose(id);
      // The rows of a saved map are the only copy of it.
      if (!(await getMapItemIdMap()).has(id)) await deleteMapSubtree(id);
   },
} satisfies WorkspaceKind;
