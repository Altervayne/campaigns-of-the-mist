// -- Local Imports --
import { decodeKeptFile } from './keptFileChannel';
import { getKeptFile } from './keptFileRepository';

// -- Type Imports --
import type { Drawer, DrawerItem, Folder, KeptFileContent } from '@/lib/types/drawer';
import type { KeptFileChannel } from './keptFileChannel';
import type { KeptFileInput } from './keptFileRecords';

/* The kept files of an exported folder or whole Drawer: which items use one, and getting them back on import. */

const HASH = /^[0-9a-f]{64}$/;

const isDrawer = (tree: Folder | Drawer): tree is Drawer => 'rootItems' in tree;

/** Every item of the tree, at any depth. */
export function itemsOfTree(tree: Folder | Drawer): DrawerItem[] {
   const items = (isDrawer(tree) ? tree.rootItems : tree.items) ?? [];
   return [...items, ...(tree.folders ?? []).flatMap(itemsOfTree)];
}

function withoutItems<T extends Folder | Drawer>(tree: T, dropped: ReadonlySet<DrawerItem>): T {
   const keep = (items: DrawerItem[] = []) => items.filter((item) => !dropped.has(item));
   const folders = (tree.folders ?? []).map((folder) => withoutItems(folder, dropped));
   return isDrawer(tree) ? { ...tree, rootItems: keep(tree.rootItems), folders } : { ...tree, items: keep(tree.items), folders };
}

export interface RestoredTree<T extends Folder | Drawer> {
   /** The tree without the items whose file cannot be had. */
   tree: T;
   /** The files to store with it. */
   files: KeptFileInput[];
   /** The names of the items left out. */
   leftOut: string[];
}

/**
 * Finds the file of every kept item in an imported tree: in the channel when its bytes match their hash, else
 * among those already stored here. An item with neither is taken out and named, never filed without its file.
 */
export async function restoreKeptFiles<T extends Folder | Drawer>(tree: T, channel: KeptFileChannel | undefined): Promise<RestoredTree<T>> {
   const kept = itemsOfTree(tree).filter(({ type }) => type === 'KEPT_FILE');
   if (kept.length === 0) return { tree, files: [], leftOut: [] };

   const files = new Map<string, KeptFileInput>();
   const dropped = new Set<DrawerItem>();
   for (const item of kept) {
      const hash = (item.content as KeptFileContent | undefined)?.payloadHash;
      if (typeof hash !== 'string' || !HASH.test(hash)) {
         dropped.add(item);
         continue;
      }
      if (files.has(hash)) continue;
      const file = (await decodeKeptFile(hash, channel?.[hash]?.base64)) ?? (await getKeptFile(hash));
      if (file) files.set(hash, file);
      else dropped.add(item);
   }
   return { tree: dropped.size > 0 ? withoutItems(tree, dropped) : tree, files: [...files.values()], leftOut: [...dropped].map(({ name }) => name) };
}
