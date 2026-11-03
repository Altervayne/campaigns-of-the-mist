// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { drawerEmbedFootprint, elementWindowOpeningSize, elementWindowSize } from './elementWindowSize';

// -- Type Imports --
import type { Card, StatusTracker } from '@/lib/types/character';

/*
 * Windows wrap their element: a card window is 274 wide, a tracker keeps that width and shrinks in height,
 * the banner and footer add their rows, and a short viewport clamps the height so the body scrolls.
 */

const viewport = { width: 1366, height: 1080 };
const faceUp = { isFlipped: false, viewMode: null, expanded: false };
const card = { id: 'c', title: 'x', isFlipped: false, cardType: 'CHALLENGE_CARD', details: { game: 'LEGENDS' } } as unknown as Card;
const status = { id: 't', name: 'x', trackerType: 'STATUS', tiers: [] } as StatusTracker;

describe('elementWindowSize', () => {
   it('wraps a card in a 274 wide window, adding the footer and banner rows', () => {
      const footprint = drawerEmbedFootprint('CHALLENGE_CARD', card, faceUp);
      expect(elementWindowSize(footprint, { banner: false, footer: false }, viewport)).toEqual({ width: 274, height: 673 });
      expect(elementWindowSize(footprint, { banner: false, footer: true }, viewport).height).toBe(718);
      expect(elementWindowSize(footprint, { banner: true, footer: true }, viewport).height).toBe(745);
   });

   it('keeps the card width for a tracker and shrinks only its height', () => {
      const footprint = drawerEmbedFootprint('STATUS_TRACKER', status, faceUp);
      expect(elementWindowSize(footprint, { banner: false, footer: false }, viewport)).toEqual({ width: 274, height: 173 });
   });

   it('widens for a side-by-side card and an expanded challenge', () => {
      expect(drawerEmbedFootprint('CHALLENGE_CARD', card, { ...faceUp, viewMode: 'SIDE_BY_SIDE' })).toEqual({ width: 504, height: 600 });
      expect(drawerEmbedFootprint('CHALLENGE_CARD', card, { ...faceUp, expanded: true })).toEqual({ width: 900, height: 560 });
   });

   it('clamps to the viewport, minus its margins', () => {
      const footprint = drawerEmbedFootprint('CHALLENGE_CARD', card, faceUp);
      expect(elementWindowSize(footprint, { banner: true, footer: true }, { width: 1366, height: 768 }).height).toBe(736);
   });

   it('opens a drawer window at a card window with its footer', () => {
      expect(elementWindowOpeningSize({ kind: 'drawerItem', itemId: 'i' }, viewport)).toEqual({ width: 274, height: 718 });
   });
});
