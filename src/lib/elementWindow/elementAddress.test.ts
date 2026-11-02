// -- Testing Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { addressKey, ownerIdOf, type ElementAddress } from './elementAddress';

const addresses: ElementAddress[] = [
   { kind: 'drawerItem', itemId: 'i1' },
   { kind: 'characterCard', characterId: 'c1', cardId: 'k1' },
   { kind: 'characterTracker', characterId: 'c1', slot: 'statuses', trackerId: 't1' },
   { kind: 'characterTracker', characterId: 'c1', slot: 'storyTags', trackerId: 't1' },
   { kind: 'characterJournal', characterId: 'c1', journalId: 'j1' },
   { kind: 'boardItem', boardId: 'b1', itemId: 'i1' },
];

describe('addressKey', () => {
   it('is unique across kinds and slots, including shared ids', () => {
      const keys = addresses.map(addressKey);
      expect(new Set(keys).size).toBe(addresses.length);
   });

   it('is stable for equal addresses', () => {
      expect(addressKey({ kind: 'boardItem', boardId: 'b1', itemId: 'i1' })).toBe(addressKey(addresses[5]));
   });
});

describe('ownerIdOf', () => {
   it('is null for a drawer item', () => {
      expect(ownerIdOf(addresses[0])).toBeNull();
   });

   it('is the character id for sheet elements', () => {
      expect(ownerIdOf(addresses[1])).toBe('c1');
      expect(ownerIdOf(addresses[2])).toBe('c1');
      expect(ownerIdOf(addresses[4])).toBe('c1');
   });

   it('is the board id for a board item', () => {
      expect(ownerIdOf(addresses[5])).toBe('b1');
   });
});
