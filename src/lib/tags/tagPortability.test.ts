// -- Library Imports --
import { beforeEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerDatabase } from '@/lib/drawer/drawerDatabase';
import * as repository from './tagRepository';
import { applyImportedTags, collectExportedTags, resolveOrCreateTagDefinition } from './tagPortability';
import { isExportedTagLibrary } from '@/lib/utils/export-import';

// -- Type Imports --
import type { ExportFile, ExportedTag, ExportedTagChannel } from '@/lib/utils/export-import';

/*
 * Unit tests for tag portability against fake-indexeddb. Covers collecting a shared element's tag channel
 * (defs + membership + image hashes, skipping soft-deleted tags) and re-applying it on import (re-link by
 * identity without overwriting appearance, create when absent, re-point onto remapped ids, skip the rest).
 */

beforeEach(async () => {
   await drawerDatabase.tags.clear();
   await drawerDatabase.tagAssignments.clear();
});

describe('collectExportedTags', () => {
   it('returns the definitions and membership for a tagged entity', async () => {
      const npc = await repository.createTag({ name: 'NPC', icon: 'user', description: 'People' });
      const loc = await repository.createTag({ name: 'Location', icon: 'map' });
      await repository.assignTag('drawerItem', 'item-1', npc.id);
      await repository.assignTag('drawerItem', 'item-1', loc.id);

      const result = await collectExportedTags([{ entityType: 'drawerItem', entityId: 'item-1' }]);

      expect(result).toBeDefined();
      expect(Object.keys(result!.channel.definitions).sort()).toEqual([npc.id, loc.id].sort());
      expect(result!.channel.definitions[npc.id]).toMatchObject({ name: 'NPC', icon: 'user', description: 'People' });
      expect(result!.channel.assignments).toHaveLength(2);
      expect(result!.channel.assignments.every((a) => a.entityType === 'drawerItem' && a.entityId === 'item-1')).toBe(true);
   });

   it('skips a soft-deleted tag and drops its membership from the channel', async () => {
      const active = await repository.createTag({ name: 'Active', icon: 'check' });
      const gone = await repository.createTag({ name: 'Gone', icon: 'x' });
      await repository.assignTag('drawerItem', 'item-1', active.id);
      await repository.assignTag('drawerItem', 'item-1', gone.id);
      await repository.softDeleteTag(gone.id);

      const result = await collectExportedTags([{ entityType: 'drawerItem', entityId: 'item-1' }]);

      expect(Object.keys(result!.channel.definitions)).toEqual([active.id]);
      expect(result!.channel.assignments).toHaveLength(1);
      expect(result!.channel.assignments[0].tagId).toBe(active.id);
   });

   it('returns undefined when the refs carry no assignments', async () => {
      await repository.createTag({ name: 'Orphan', icon: 'user' });
      const result = await collectExportedTags([{ entityType: 'drawerItem', entityId: 'untagged' }]);
      expect(result).toBeUndefined();
   });

   it('collects the image hashes of image-bearing tags', async () => {
      const withImage = await repository.createTag({ name: 'Portrait', icon: 'user', imageAssetHash: 'hash-abc' });
      const iconOnly = await repository.createTag({ name: 'Plain', icon: 'tag' });
      await repository.assignTag('mapLocation', 'pin-1', withImage.id);
      await repository.assignTag('mapLocation', 'pin-1', iconOnly.id);

      const result = await collectExportedTags([{ entityType: 'mapLocation', entityId: 'pin-1' }]);

      expect([...result!.imageHashes]).toEqual(['hash-abc']);
   });
});

describe('applyImportedTags', () => {
   /** A one-entity channel: a single file tag id applied to one in-file entity. */
   function channelOf(fileTagId: string, def: ExportedTagChannel['definitions'][string], entityType: 'drawerItem' | 'mapLocation', entityId: string): ExportedTagChannel {
      return { definitions: { [fileTagId]: def }, assignments: [{ entityType, entityId, tagId: fileTagId }] };
   }

   const DEF = { name: 'NPC', icon: 'star', imageAssetHash: null, description: 'imported', color: 'blue', display: 'full' as const };

   it('re-links to an existing same-name tag without duplicating or overwriting its appearance', async () => {
      const existing = await repository.createTag({ name: 'NPC', icon: 'user', color: 'red', description: 'local' });
      const channel = channelOf('file-tag', DEF, 'drawerItem', 'old-1');

      await applyImportedTags(channel, new Map([['drawerItem:old-1', 'new-1']]));

      const active = await repository.listActiveTags();
      expect(active).toHaveLength(1);
      // The existing tag's appearance is untouched (icon/color/description from the library, not the file).
      expect(active[0]).toMatchObject({ id: existing.id, icon: 'user', color: 'red', description: 'local' });
      const applied = await repository.getTagsForEntity('drawerItem', 'new-1');
      expect(applied.map((t) => t.id)).toEqual([existing.id]);
   });

   it('creates a tag from the definition when none matches by identity', async () => {
      const channel = channelOf('file-tag', DEF, 'drawerItem', 'old-1');

      await applyImportedTags(channel, new Map([['drawerItem:old-1', 'new-1']]));

      const active = await repository.listActiveTags();
      expect(active).toHaveLength(1);
      expect(active[0]).toMatchObject({ name: 'NPC', icon: 'star', color: 'blue', description: 'imported' });
      const applied = await repository.getTagsForEntity('drawerItem', 'new-1');
      expect(applied.map((t) => t.name)).toEqual(['NPC']);
   });

   it('re-points membership onto the remapped new entity id', async () => {
      const channel = channelOf('file-tag', DEF, 'drawerItem', 'old-1');

      await applyImportedTags(channel, new Map([['drawerItem:old-1', 'new-99']]));

      expect(await repository.getTagsForEntity('drawerItem', 'old-1')).toHaveLength(0);
      expect(await repository.getTagsForEntity('drawerItem', 'new-99')).toHaveLength(1);
   });

   it('skips an assignment whose entity is absent from the remap, leaving it dangling', async () => {
      const channel: ExportedTagChannel = {
         definitions: { 'file-tag': DEF },
         assignments: [
            { entityType: 'drawerItem', entityId: 'mapped', tagId: 'file-tag' },
            { entityType: 'drawerItem', entityId: 'unmapped', tagId: 'file-tag' },
         ],
      };

      await applyImportedTags(channel, new Map([['drawerItem:mapped', 'new-1']]));

      expect(await repository.getTagsForEntity('drawerItem', 'new-1')).toHaveLength(1);
      // The unmapped entity never got a membership, and no stray row was minted for the old id.
      const allRows = await drawerDatabase.tagAssignments.toArray();
      expect(allRows).toHaveLength(1);
      expect(allRows[0].entityId).toBe('new-1');
   });

   it('re-points both entity kinds in one remap', async () => {
      const channel: ExportedTagChannel = {
         definitions: { 'file-tag': DEF },
         assignments: [
            { entityType: 'drawerItem', entityId: 'di-old', tagId: 'file-tag' },
            { entityType: 'mapLocation', entityId: 'ml-old', tagId: 'file-tag' },
         ],
      };

      await applyImportedTags(channel, new Map([
         ['drawerItem:di-old', 'di-new'],
         ['mapLocation:ml-old', 'ml-new'],
      ]));

      expect(await repository.getTagsForEntity('drawerItem', 'di-new')).toHaveLength(1);
      expect(await repository.getTagsForEntity('mapLocation', 'ml-new')).toHaveLength(1);
      // One created tag, shared by both memberships (identity re-link within the same run).
      expect(await repository.listActiveTags()).toHaveLength(1);
   });

   it('is a no-op on an absent channel', async () => {
      await applyImportedTags(undefined, new Map([['drawerItem:x', 'y']]));
      expect(await repository.listActiveTags()).toHaveLength(0);
      expect(await drawerDatabase.tagAssignments.toArray()).toHaveLength(0);
   });
});

describe('resolveOrCreateTagDefinition', () => {
   const def = (over: Partial<ExportedTag> = {}): ExportedTag => ({ name: 'NPC', icon: 'star', imageAssetHash: null, description: 'imported', color: 'blue', display: 'full', ...over });

   it('re-links to a same-name active tag without duplicating or touching its appearance', async () => {
      const existing = await repository.createTag({ name: 'NPC', icon: 'user', color: 'red', description: 'local' });

      const result = await resolveOrCreateTagDefinition(def());

      expect(result).toEqual({ id: existing.id, created: false });
      const active = await repository.listActiveTags();
      expect(active).toHaveLength(1);
      expect(active[0]).toMatchObject({ id: existing.id, icon: 'user', color: 'red', description: 'local' });
   });

   it('matches identity case- and space-insensitively', async () => {
      const existing = await repository.createTag({ name: 'NPC', icon: 'user' });
      const result = await resolveOrCreateTagDefinition(def({ name: '  npc  ' }));
      expect(result).toEqual({ id: existing.id, created: false });
      expect(await repository.listActiveTags()).toHaveLength(1);
   });

   it('creates a fresh tag from the definition when none matches', async () => {
      const result = await resolveOrCreateTagDefinition(def({ name: 'Fresh', icon: 'map' }));

      expect(result.created).toBe(true);
      const active = await repository.listActiveTags();
      expect(active).toHaveLength(1);
      expect(active[0]).toMatchObject({ id: result.id, name: 'Fresh', icon: 'map', color: 'blue', description: 'imported' });
   });
});

describe('bulk tag library import', () => {
   const def = (over: Partial<ExportedTag> = {}): ExportedTag => ({ name: 'NPC', icon: 'user', imageAssetHash: null, description: '', color: null, display: 'full', ...over });

   it('validates a TAG_LIBRARY envelope and rejects non-library shapes', () => {
      const file = { fileType: 'TAG_LIBRARY', game: 'NEUTRAL', content: { tags: [def(), def({ name: 'Location', icon: 'map' })] } } as unknown as ExportFile;
      expect(isExportedTagLibrary(file)).toBe(true);

      // An empty library is valid.
      expect(isExportedTagLibrary({ fileType: 'TAG_LIBRARY', game: 'NEUTRAL', content: { tags: [] } } as unknown as ExportFile)).toBe(true);
      // Wrong type, missing array, and an image-bearing entry whose bytes are absent are all rejected.
      expect(isExportedTagLibrary({ fileType: 'TAG', game: 'NEUTRAL', content: { tags: [] } } as unknown as ExportFile)).toBe(false);
      expect(isExportedTagLibrary({ fileType: 'TAG_LIBRARY', game: 'NEUTRAL', content: {} } as unknown as ExportFile)).toBe(false);
      expect(isExportedTagLibrary({ fileType: 'TAG_LIBRARY', game: 'NEUTRAL', content: { tags: [def({ imageAssetHash: 'img-h' })] }, assets: {} } as unknown as ExportFile)).toBe(false);
   });

   it('creates the new tags and re-links the already-present ones, tallying counts', async () => {
      // A library of three: one matches an existing tag by identity, two are new.
      const existing = await repository.createTag({ name: 'NPC', icon: 'user', color: 'red' });
      const library = [def({ name: 'NPC' }), def({ name: 'Location', icon: 'map' }), def({ name: 'Faction', icon: 'flag' })];

      // Mirror the hook's loop over a validated library, tallying created vs re-linked.
      let created = 0;
      let relinked = 0;
      for (const entry of library) {
         const result = await resolveOrCreateTagDefinition(entry);
         if (result.created) created += 1;
         else relinked += 1;
      }

      expect(created).toBe(2);
      expect(relinked).toBe(1);
      const active = await repository.listActiveTags();
      expect(active.map((tag) => tag.name).sort()).toEqual(['Faction', 'Location', 'NPC']);
      // The re-linked tag kept its local appearance (never clobbered by the file definition).
      expect(active.find((tag) => tag.name === 'NPC')).toMatchObject({ id: existing.id, icon: 'user', color: 'red' });
   });
});
