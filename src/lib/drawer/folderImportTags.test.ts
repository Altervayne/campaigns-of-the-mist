// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from './drawerDatabase';
import { importNestedFolderAsRecords } from './drawerRepository';
import * as tags from '@/lib/tags/tagRepository';
import { applyImportedTags } from '@/lib/tags/tagPortability';

// -- Type Imports --
import type { DrawerItem, DrawerItemContent, Folder } from '@/lib/types/drawer';
import type { ExportedTagChannel } from '@/lib/utils/export-import';

/*
 * Folder-import tag portability wiring. A FOLDER / FULL_DRAWER import re-IDs its items (fresh wrapper ids) and
 * surfaces the old->new item id map; the store turns that map into a `drawerItem:` remap and hands it to
 * `applyImportedTags` AFTER the item write. These tests drive that seam against fake-indexeddb: import a nested
 * folder, build the remap exactly as the store does, apply the channel, and prove each item's tags land on its
 * NEW id (re-link vs create both covered, untagged item stays clean). The re-link/create internals are the
 * helper's own tests; this locks the remap-from-itemIdMap wiring.
 */

beforeEach(async () => {
   await drawerDatabase.folders.clear();
   await drawerDatabase.items.clear();
   await drawerDatabase.tags.clear();
   await drawerDatabase.tagAssignments.clear();
});

function makeItem(id: string, name: string): DrawerItem {
   return { id, game: 'LEGENDS', type: 'CHARACTER_CARD', name, content: { id: `content-${id}`, label: name } as unknown as DrawerItemContent };
}

/** A nested folder: two items at root (A, C) and one deeper (B). A and B are tagged in the channel, C is not. */
function makeTaggedTree(): Folder {
   return {
      id: 'f-root', name: 'Campaign',
      items: [makeItem('old-a', 'Captain'), makeItem('old-c', 'Untagged')],
      folders: [{ id: 'f-sub', name: 'NPCs', items: [makeItem('old-b', 'Innkeeper')], folders: [] }],
   };
}

function def(name: string): ExportedTagChannel['definitions'][string] {
   return { name, icon: 'user', imageAssetHash: null, description: `${name} from file`, color: 'blue', display: 'full' };
}

/** The channel a FOLDER export would carry: NPC (re-links to an existing library tag), Location (created). */
function makeChannel(): ExportedTagChannel {
   return {
      definitions: { 'ft-npc': def('NPC'), 'ft-loc': def('Location') },
      assignments: [
         { entityType: 'drawerItem', entityId: 'old-a', tagId: 'ft-npc' },
         { entityType: 'drawerItem', entityId: 'old-b', tagId: 'ft-loc' },
      ],
   };
}

/** Mirrors the store's `applyImportedTreeTags`: every itemIdMap entry becomes a `drawerItem:` remap key. */
function remapFromItemIdMap(itemIdMap: Map<string, string>): Map<string, string> {
   const remap = new Map<string, string>();
   for (const [oldId, newId] of itemIdMap) remap.set(`drawerItem:${oldId}`, newId);
   return remap;
}

describe('folder import tag wiring', () => {
   it('re-points each contained item\'s tags onto its new id (re-link existing + create), leaving the untagged item clean', async () => {
      // An existing library tag for the re-link path; the created path mints the other.
      const existingNpc = await tags.createTag({ name: 'NPC', icon: 'shield', color: 'red', description: 'local' });

      const { itemIdMap } = await importNestedFolderAsRecords(makeTaggedTree(), null);
      expect([...itemIdMap.keys()].sort()).toEqual(['old-a', 'old-b', 'old-c']);

      await applyImportedTags(makeChannel(), remapFromItemIdMap(itemIdMap));

      const newA = itemIdMap.get('old-a')!;
      const newB = itemIdMap.get('old-b')!;
      const newC = itemIdMap.get('old-c')!;

      // A re-linked to the existing NPC (same id, appearance untouched), not a duplicate.
      const onA = await tags.getTagsForEntity('drawerItem', newA);
      expect(onA.map((t) => t.id)).toEqual([existingNpc.id]);
      expect(onA[0]).toMatchObject({ icon: 'shield', color: 'red', description: 'local' });

      // B got the created Location tag.
      const onB = await tags.getTagsForEntity('drawerItem', newB);
      expect(onB.map((t) => t.name)).toEqual(['Location']);

      // C carried no membership, so it stays clean.
      expect(await tags.getTagsForEntity('drawerItem', newC)).toHaveLength(0);

      // Nothing was left stranded on the in-file ids.
      expect(await tags.getTagsForEntity('drawerItem', 'old-a')).toHaveLength(0);
      expect(await tags.getTagsForEntity('drawerItem', 'old-b')).toHaveLength(0);

      // Exactly two active tags: the re-linked existing NPC and the created Location (no NPC duplicate).
      expect((await tags.listActiveTags()).map((t) => t.name).sort()).toEqual(['Location', 'NPC']);
   });
});
