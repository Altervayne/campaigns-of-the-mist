// -- Utils Imports --
import { MIGHT_LEVELS } from '@/lib/cards/might';

// -- Type Imports --
import type { GameSystem, GeneralItemType } from '@/lib/types/common';
import type {
   BlandTag,
   Card,
   CardDetails,
   ChallengeAbility,
   ChallengeSpecial,
   ChallengeStatus,
   CityChallengeDetails,
   CityCrewDetails,
   CityCustomMove,
   CityMove,
   CityRiftDetails,
   CityThemeDetails,
   CrewMember,
   FellowshipRelationship,
   ImageCardDetails,
   LegendsChallengeDetails,
   LegendsFellowshipDetails,
   LegendsHeroDetails,
   LegendsThemeDetails,
   MightyTag,
   OtherscapeChallengeDetails,
   OtherscapeCharacterDetails,
   OtherscapeCrewDetails,
   OtherscapeLoadoutDetails,
   OtherscapeThemeDetails,
   StatusTracker,
   StoryTagTracker,
   StoryThemeTracker,
   Tag,
   Tracker,
} from '@/lib/types/character';

/*
 * Whether harmonized content is a card or tracker the app can hold: a renderer exists for it, and every field
 * the renderers, editors, and store actions read without a guard is there. A field they do guard may be
 * missing, so a file from an older version still passes.
 */

type Check = (value: unknown) => boolean;

/** One check per field of `T`, optional ones included, so a field added to a domain type must be given one here. */
type Shape<T> = { readonly [Field in keyof T]-?: Check };

// ---- Field checks ----

/** Only compared or defaulted, so any value or none is safe. */
const unread: Check = () => true;

/** Drawn as it is, or defaulted when missing. React draws no object. */
const printable: Check = (value) => value === null || typeof value !== 'object';

/** Handed to a string method, so it has to be there. */
const text: Check = (value) => typeof value === 'string';

const matching = <T>(shape: Shape<T>): Check => (value) => {
   if (typeof value !== 'object' || value === null) return false;
   const record = value as Record<string, unknown>;
   return Object.entries<Check>(shape).every(([field, check]) => check(record[field]));
};

const listOf = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);

/** A list of rows. Every action finds its row by id, and a copy only mints a new id over an existing one. */
const rowsOf = <T extends { id: string }>(shape: Shape<Omit<T, 'id'>>): Check =>
   listOf(matching<{ id: string }>({ id: text, ...shape }));

/** The details of a card. The table below already picks them by `game`. */
const details = <T extends CardDetails>(shape: Shape<Omit<T, 'game'>>): Check => matching(shape);

// ---- Rows ----

const TAG: Shape<Omit<Tag, 'id'>> = { name: printable, isActive: unread, isScratched: unread };
const tags = rowsOf<Tag>(TAG);
const mainTag = matching<Tag>({ id: unread, ...TAG });
const blandTags = rowsOf<BlandTag>({ name: printable });
const relationships = rowsOf<FellowshipRelationship>({ companionName: printable, relationshipTag: printable });
const crewMembers = rowsOf<CrewMember>({ name: printable, help: printable, hurt: printable });
const statuses = rowsOf<ChallengeStatus>({ name: printable, tier: printable });
const moves = rowsOf<CityMove>({ text });

// ---- Card details ----

const THEME_TAGS = { mainTag, powerTags: tags, weaknessTags: tags, improvements: blandTags };
const LEGENDS_TRACKS = { abandon: unread, improve: unread, milestone: unread };
const CHALLENGE_FRONT = { assetId: printable, challengeLevel: printable, flavor: text };
const CHALLENGE_LISTS = {
   limits: statuses,
   statuses,
   tags: blandTags,
   abilities: rowsOf<ChallengeAbility>({
      tag: printable,
      flavor: text,
      consequences: rowsOf<ChallengeAbility['consequences'][number]>({ text }),
   }),
   specials: rowsOf<ChallengeSpecial>({ name: printable, body: text }),
};

/** The details each card needs, by type and game. A pair missing here has no renderer. */
const CARD_DETAILS: Partial<Record<GeneralItemType, Partial<Record<GameSystem, Check>>>> = {
   CHARACTER_CARD: {
      LEGENDS: details<LegendsHeroDetails>({
         // The sheet takes its own name from this one.
         characterName: text,
         fellowshipRelationships: relationships,
         promise: unread,
         quintessences: blandTags,
         backpack: tags,
      }),
      CITY_OF_MIST: details<CityRiftDetails>({
         characterName: text,
         mythos: printable,
         logos: printable,
         crewMembers,
         buildup: unread,
         nemeses: tags,
      }),
      OTHERSCAPE: details<OtherscapeCharacterDetails>({
         characterName: printable,
         // Recounted from the themes of the sheet whenever a card is added.
         essence: unread,
         crewRelationships: relationships,
         specials: tags,
      }),
   },
   CHARACTER_THEME: {
      LEGENDS: details<LegendsThemeDetails>({ ...THEME_TAGS, ...LEGENDS_TRACKS, themebook: text, themeType: text, quest: printable }),
      CITY_OF_MIST: details<CityThemeDetails>({ ...THEME_TAGS, themebook: text, themeType: text, attention: unread, fadeOrCrack: unread, mystery: printable }),
      OTHERSCAPE: details<OtherscapeThemeDetails>({ ...THEME_TAGS, themebook: text, themeType: text, attention: unread, fadeOrCrack: unread, mystery: printable }),
   },
   GROUP_THEME: {
      LEGENDS: details<LegendsFellowshipDetails>({ ...THEME_TAGS, ...LEGENDS_TRACKS, quest: printable }),
      CITY_OF_MIST: details<CityCrewDetails>({ ...THEME_TAGS, attention: unread, crack: unread, identity: printable }),
      OTHERSCAPE: details<OtherscapeCrewDetails>({ ...THEME_TAGS, attention: unread, crack: unread, identity: printable }),
   },
   LOADOUT_THEME: {
      OTHERSCAPE: details<OtherscapeLoadoutDetails>({ ...THEME_TAGS, attention: unread, crack: unread, description: printable, wildcardSlots: printable }),
   },
   CHALLENGE_CARD: {
      LEGENDS: details<LegendsChallengeDetails>({
         ...CHALLENGE_FRONT,
         ...CHALLENGE_LISTS,
         types: listOf(printable),
         // The level picks the icon to render.
         mightyTags: rowsOf<MightyTag>({ level: (value) => MIGHT_LEVELS.some((level) => level === value), label: printable }),
      }),
      OTHERSCAPE: details<OtherscapeChallengeDetails>({ ...CHALLENGE_FRONT, ...CHALLENGE_LISTS }),
      CITY_OF_MIST: details<CityChallengeDetails>({
         ...CHALLENGE_FRONT,
         primaryType: unread,
         logosSubtitle: printable,
         mythosSubtitle: printable,
         spectrums: statuses,
         customMoves: rowsOf<CityCustomMove>({ name: printable, description: text }),
         hardMoves: moves,
         softMoves: moves,
      }),
   },
   // Harmonization makes every portrait neutral.
   IMAGE_CARD: {
      NEUTRAL: details<ImageCardDetails>({ assetId: printable, fit: unread, width: unread, height: unread }),
   },
};

/** Cards whose title is trimmed as it stands. The others fall back to a label. */
const TITLED_CARDS: ReadonlySet<GeneralItemType> = new Set(['CHALLENGE_CARD', 'IMAGE_CARD']);

/** Whether `value` is a card with a renderer for its type and game, carrying all that the app needs of it. */
export function isUsableCard(value: unknown): value is Card {
   const card = value as Partial<Card> | null | undefined;
   const detailsCheck = card?.cardType && card.details && CARD_DETAILS[card.cardType]?.[card.details.game];
   if (!detailsCheck) return false;
   return matching<Card>({
      id: text,
      title: TITLED_CARDS.has(card.cardType!) ? text : printable,
      isFlipped: unread,
      viewMode: unread,
      expanded: unread,
      cardType: unread,
      details: detailsCheck,
   })(card);
}

// ---- Trackers ----

const TRACKERS: Record<Tracker['trackerType'], Check> = {
   STATUS: matching<StatusTracker>({ id: text, name: text, trackerType: unread, tiers: listOf(unread) }),
   STORY_TAG: matching<StoryTagTracker>({ id: text, name: text, trackerType: unread, isScratched: unread, isWeakness: unread }),
   STORY_THEME: matching<StoryThemeTracker>({
      id: text,
      name: text,
      trackerType: unread,
      mainTag: matching<Tag>({ id: unread, ...TAG, name: text }),
      powerTags: tags,
      weaknessTags: tags,
   }),
};

/** Whether `value` is a tracker of a known kind, carrying all that the app needs of it. */
export function isUsableTracker(value: unknown): value is Tracker {
   const trackerType = (value as Partial<Tracker> | null | undefined)?.trackerType;
   return trackerType !== undefined && Object.hasOwn(TRACKERS, trackerType) && TRACKERS[trackerType](value);
}
