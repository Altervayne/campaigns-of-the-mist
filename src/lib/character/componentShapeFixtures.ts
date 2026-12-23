// -- Utils Imports --
import { buildCard } from '@/lib/cards/buildCard';
import { newAbility, newConsequence, newCustomMove, newHardMove, newMightyTag, newSoftMove, newSpecial, newStatus, newTag } from '@/lib/cards/challengeCardFactories';
import { emptyTracker } from '@/lib/trackers/emptyTracker';

// -- Type Imports --
import type { Card, Tracker } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/common';
import type { CreateCardOptions } from '@/lib/types/creation';

/*
 * Test data for the component shape: every card and tracker with a row in each of its lists, and the ways to
 * damage one. Only tests import it.
 */

export const GAMES = ['LEGENDS', 'CITY_OF_MIST', 'OTHERSCAPE'] as const;
export const CARD_TYPES = ['CHARACTER_CARD', 'CHARACTER_THEME', 'GROUP_THEME', 'LOADOUT_THEME', 'CHALLENGE_CARD'] as const;
export type CardType = CreateCardOptions['cardType'];

const RELATION = { id: 'r', companionName: '', relationshipTag: '' };
const TAG = { id: 't', name: '', isActive: false, isScratched: false };
const ROWS: Partial<Record<CardType, Partial<Record<GameSystem, object>>>> = {
   CHARACTER_CARD: {
      LEGENDS: { fellowshipRelationships: [RELATION], quintessences: [newTag()], backpack: [TAG] },
      CITY_OF_MIST: { crewMembers: [{ id: 'c', name: '', help: '', hurt: '' }], nemeses: [TAG] },
      OTHERSCAPE: { crewRelationships: [RELATION], specials: [TAG] },
   },
   CHALLENGE_CARD: {
      CITY_OF_MIST: { spectrums: [newStatus()], customMoves: [newCustomMove()], hardMoves: [newHardMove()], softMoves: [newSoftMove()] },
   },
};
const SHARED_CHALLENGE = { limits: [newStatus()], statuses: [newStatus()], tags: [newTag()], specials: [newSpecial()], abilities: [{ ...newAbility(), consequences: [newConsequence()] }] };

/** A fresh card with a row in every list. */
export function filledCard(cardType: CardType, game: GameSystem): Card {
   const card = buildCard(game, { cardType, powerTagsCount: 1, weaknessTagsCount: 1 }, 'Name')!;
   const rows = ROWS[cardType]?.[game]
      ?? (cardType === 'CHALLENGE_CARD' ? { ...SHARED_CHALLENGE, ...(game === 'LEGENDS' && { types: ['Foe'], mightyTags: [newMightyTag()] }) } : { improvements: [newTag()] });
   return { ...card, details: { ...card.details, ...rows } } as Card;
}

/** The tracker of `trackerType` with a row in every list. */
export function filledTracker(trackerType: Tracker['trackerType']): Tracker {
   return trackerType === 'STORY_THEME'
      ? { ...emptyTracker(trackerType), powerTags: [TAG], weaknessTags: [TAG] }
      : emptyTracker(trackerType);
}

/** `source` with the value at `path` replaced, or removed when `value` is undefined. */
export function withValue(source: unknown, path: string, value?: unknown): unknown {
   const copy = structuredClone(source) as Record<string, unknown>;
   const keys = path.split('.');
   const last = keys.pop()!;
   const parent = keys.reduce((node, key) => node[key] as Record<string, unknown>, copy);
   if (value === undefined) delete parent[last];
   else parent[last] = value;
   return copy;
}

/** The path of every field in `node`, through its lists. */
export function pathsOf(node: unknown, prefix = ''): string[] {
   if (!node || typeof node !== 'object') return [];
   return Object.entries(node).flatMap(([key, value]) => [...(Array.isArray(node) ? [] : [`${prefix}${key}`]), ...pathsOf(value, `${prefix}${key}.`)]);
}
