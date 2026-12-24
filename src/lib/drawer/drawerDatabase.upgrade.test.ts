// -- Library Imports --
import Dexie from 'dexie';
import { afterEach, expect, it } from 'vitest';

// -- Local Imports --
import { DrawerDatabase } from './drawerDatabase';

/* Opening a database of an earlier version: every row stays as it was. */

const NAME = 'CharactersOfTheMistDrawerDatabase';
let opened: DrawerDatabase | undefined;
afterEach(async () => {
   opened?.close();
   await Dexie.delete(NAME);
});

it('adds the kept files to a version 14 database and changes nothing else', async () => {
   const current = new DrawerDatabase();
   const schema = Object.fromEntries(current.tables
      .filter(({ name }) => name !== 'keptFiles')
      .map(({ name, schema: { primKey, indexes } }) => [name, [primKey, ...indexes].map(({ src }) => src).join(', ')]));
   current.close();

   const old = new Dexie(NAME);
   old.version(14).stores(schema);
   const rows: Record<string, object[]> = {};
   for (const table of old.tables) {
      const key = table.schema.primKey.keyPath as string;
      rows[table.name] = [{ [key]: 'a', name: 'First', content: { nested: [1, 2] }, createdAt: 1 }, { [key]: 'b', order: 2 }];
      await table.bulkPut(rows[table.name]);
   }
   old.close();

   opened = new DrawerDatabase();
   await opened.open();
   expect(opened.verno).toBe(15);
   expect(Object.keys(rows).length).toBeGreaterThan(10);
   for (const [name, before] of Object.entries(rows)) expect(await opened.table(name).toArray(), name).toEqual(before);
   expect(await opened.keptFiles.count()).toBe(0);
});
