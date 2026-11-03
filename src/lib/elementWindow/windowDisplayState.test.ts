// -- Library Imports --
import { describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { createCharacterStore } from '@/lib/stores/characterStore';
import { createEmbedSync, readEmbedItem } from '@/lib/board/useEmbedCharacterStore';
import { overlayWindowDisplayState, readWindowCardDisplay, stripWindowDisplayState } from './windowDisplayState';

// -- Type Imports --
import type { Card, StatusTracker } from '@/lib/types/character';
import type { RollTableContent } from '@/lib/rolltable/types';

/*
 * Window-local display state never reaches the stored row (strip), and a reseed carrying the window's display
 * state over a just-committed row is recognized by the embed sync as its own echo (overlay).
 */

const card = (overrides: Partial<Card> = {}): Card =>
   ({ id: 'card-1', title: 'Hag', isFlipped: false, cardType: 'CHALLENGE_CARD', details: { game: 'LEGENDS', flavor: 'reeds' }, ...overrides } as unknown as Card);

describe('stripWindowDisplayState', () => {
   it('keeps the stored flip, view mode and expanded state and takes everything else from the edit', () => {
      const stored = card({ isFlipped: false, viewMode: 'FLIP', expanded: false });
      const next = card({ title: 'Marrow-Hag', isFlipped: true, viewMode: 'SIDE_BY_SIDE', expanded: true });

      const out = stripWindowDisplayState('CHALLENGE_CARD', next, stored);

      expect(out.title).toBe('Marrow-Hag');
      expect(out.isFlipped).toBe(false);
      expect(out.viewMode).toBe('FLIP');
      expect(out.expanded).toBe(false);
   });

   it('drops a display field the stored row never had', () => {
      const stored = card();
      const out = stripWindowDisplayState('CHALLENGE_CARD', card({ viewMode: 'SIDE_BY_SIDE', expanded: true }), stored);
      expect('viewMode' in out).toBe(false);
      expect('expanded' in out).toBe(false);
      expect(JSON.stringify(out)).toBe(JSON.stringify(stored));
   });

   it('keeps a roll table\'s layout and roll results from the stored row', () => {
      const stored: RollTableContent = { title: 'Rumors', entries: [], lastRoll: null, history: [] };
      const next = { ...stored, title: 'Omens', lastRoll: { entryId: 'e1' }, history: [{ entryId: 'e1' }] } as unknown as RollTableContent;
      const out = stripWindowDisplayState('ROLL_TABLE', next, stored);
      expect(out.title).toBe('Omens');
      expect(out.lastRoll).toBeNull();
      expect(out.history).toEqual([]);
   });

   it('leaves a tracker untouched', () => {
      const tracker = { id: 't1', trackerType: 'STATUS', name: 'bleeding', tiers: [false, true] } as unknown as StatusTracker;
      expect(stripWindowDisplayState('STATUS_TRACKER', tracker, { name: 'other' })).toBe(tracker);
   });
});

describe('overlayWindowDisplayState', () => {
   it('shows the stored row under the window\'s display state', () => {
      const out = overlayWindowDisplayState('CHALLENGE_CARD', card({ title: 'Stored' }), readWindowCardDisplay(card({ isFlipped: true })));
      expect(out.title).toBe('Stored');
      expect(out.isFlipped).toBe(true);
   });

   it('makes a reseed of the just-committed row a no-op for the embed sync', () => {
      const storedBefore = card();
      const local = overlayWindowDisplayState('CHALLENGE_CARD', storedBefore, readWindowCardDisplay(storedBefore));
      const store = createCharacterStore();
      store.temporal.getState().pause();
      const commits: unknown[] = [];
      const sync = createEmbedSync(store, 'cards', local, (next) => commits.push(next));

      // The window flips its card, then edits it: both reach the sink, which writes the stripped value.
      store.getState().actions.flipCard('card-1');
      store.getState().actions.updateCardDetails('card-1', { flavor: 'mist' });
      const committed = stripWindowDisplayState('CHALLENGE_CARD', commits[commits.length - 1], storedBefore);
      expect((committed as Card).isFlipped).toBe(false);

      const before = store.getState().character;
      const onSet = vi.fn();
      const unsubscribe = store.subscribe(onSet);
      sync.reseed(overlayWindowDisplayState('CHALLENGE_CARD', committed, readEmbedItem('cards', store.getState().character)));

      expect(onSet).not.toHaveBeenCalled();
      expect(store.getState().character).toBe(before);
      expect(commits).toHaveLength(2);
      unsubscribe();
      sync.dispose();
   });
});

describe('readWindowCardDisplay', () => {
   it('reads a card\'s display state and defaults anything else to face up', () => {
      expect(readWindowCardDisplay(card({ isFlipped: true, viewMode: 'SIDE_BY_SIDE', expanded: true })))
         .toEqual({ isFlipped: true, viewMode: 'SIDE_BY_SIDE', expanded: true });
      expect(readWindowCardDisplay(undefined)).toEqual({ isFlipped: false, viewMode: null, expanded: false });
   });
});
