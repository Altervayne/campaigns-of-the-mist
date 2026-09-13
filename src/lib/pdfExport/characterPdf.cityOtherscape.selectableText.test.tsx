// A full City of Mist and a full Otherscape character must render through CharacterPdfDocument without
// throwing and carry real, selectable text (not a rasterized image). Mirrors the LEGENDS selectable-text
// guard; covers every City and Otherscape card type, including the Otherscape essence hexagon's SVG labels.

import { describe, it, expect } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { CharacterPdfDocument } from '@/components/organisms/pdfExport/CharacterPdfDocument';
import type { Character } from '@/lib/types/character';

function tag(id: string, name: string, extra?: { isActive?: boolean; isScratched?: boolean }) {
   return { id, name, isActive: extra?.isActive ?? false, isScratched: extra?.isScratched ?? false };
}

const CITY = {
   themeTag: 'The Shrouded Mirror',
   riftName: 'Victor Hale',
   nemesis: 'The Hollow King',
} as const;

function makeCityCharacter(): Character {
   const theme = {
      id: 'city-theme', title: 'Mirror', isFlipped: false, cardType: 'CHARACTER_THEME' as const,
      details: {
         game: 'CITY_OF_MIST' as const, themebook: 'The Reflection', themeType: 'Mythos' as const,
         attention: 1, fadeOrCrack: 0,
         mainTag: tag('ct-main', CITY.themeTag, { isActive: true }),
         powerTags: [tag('ct-p1', 'Step through glass', { isActive: true })],
         weaknessTags: [tag('ct-w1', 'Drawn to reflections')],
         mystery: 'What broke the first mirror?',
         improvements: [{ id: 'ct-i1', name: 'Walk the mirror-road' }],
      },
   };
   const crew = {
      id: 'city-crew', title: 'Crew', isFlipped: false, cardType: 'GROUP_THEME' as const,
      details: {
         game: 'CITY_OF_MIST' as const, attention: 0, crack: 1,
         mainTag: tag('cc-main', 'The Night Market Irregulars', { isActive: true }),
         powerTags: [tag('cc-p1', 'Know a guy')],
         weaknessTags: [tag('cc-w1', 'Owe too many favors')],
         identity: 'We keep the city honest.',
         improvements: [{ id: 'cc-i1', name: 'Safe house' }],
      },
   };
   const rift = {
      id: 'city-rift', title: CITY.riftName, isFlipped: false, cardType: 'CHARACTER_CARD' as const,
      details: {
         game: 'CITY_OF_MIST' as const, characterName: CITY.riftName,
         mythos: 'A shard of the Mirror World', logos: 'A disgraced detective',
         crewMembers: [{ id: 'cm1', name: 'Rosa', help: '+1', hurt: '-1' }],
         buildup: 2,
         nemeses: [tag('cr-n1', CITY.nemesis, { isActive: true })],
      },
   };
   return {
      id: 'city1', name: CITY.riftName, game: 'CITY_OF_MIST', journals: [],
      cards: [theme, crew, rift],
      sheetLayout: [
         { kind: 'card', id: theme.id },
         { kind: 'card', id: crew.id },
         { kind: 'card', id: rift.id },
      ],
      trackers: { statuses: [], storyTags: [], storyThemes: [] },
   };
}

const OS = {
   themeTag: 'Neon Oracle',
   gear: 'Plasma Carbine',
   mercName: 'Nyx Vega',
   special: 'Ghost Protocol',
   essence: 'Spiritualist',
} as const;

function makeOtherscapeCharacter(): Character {
   const theme = {
      id: 'os-theme', title: 'Oracle', isFlipped: false, cardType: 'CHARACTER_THEME' as const,
      details: {
         game: 'OTHERSCAPE' as const, themebook: 'The Augur', themeType: 'Self' as const,
         attention: 2, fadeOrCrack: 1,
         mainTag: tag('ot-main', OS.themeTag, { isActive: true }),
         powerTags: [tag('ot-p1', 'Read the datastream', { isActive: true })],
         weaknessTags: [tag('ot-w1', 'Haunted by futures')],
         mystery: 'Whose voice is in the noise?',
         improvements: [{ id: 'ot-i1', name: 'Deeper sight' }],
      },
   };
   const crew = {
      id: 'os-crew', title: 'Crew', isFlipped: false, cardType: 'GROUP_THEME' as const,
      details: {
         game: 'OTHERSCAPE' as const, attention: 1, crack: 0,
         mainTag: tag('oc-main', 'The Blackwire Syndicate', { isActive: true }),
         powerTags: [tag('oc-p1', 'Own the network')],
         weaknessTags: [tag('oc-w1', 'Hunted by the board')],
         identity: 'We move in the dark fiber.',
         improvements: [{ id: 'oc-i1', name: 'Dead drop' }],
      },
   };
   const loadout = {
      id: 'os-loadout', title: 'Kit', isFlipped: false, cardType: 'LOADOUT_THEME' as const,
      details: {
         game: 'OTHERSCAPE' as const, attention: 1, crack: 0,
         mainTag: tag('ol-main', 'Loadout'),
         powerTags: [tag('ol-g1', OS.gear), tag('ol-g2', 'Spare cells', { isScratched: true })],
         weaknessTags: [tag('ol-f1', 'Overheats')],
         description: null,
         improvements: [{ id: 'ol-i1', name: 'Modular mount' }],
         wildcardSlots: 2,
      },
   };
   const merc = {
      id: 'os-merc', title: OS.mercName, isFlipped: false, cardType: 'CHARACTER_CARD' as const,
      details: {
         game: 'OTHERSCAPE' as const, characterName: OS.mercName,
         essence: { mythos: 1, self: 1, noise: 0 }, // Self + Mythos = Spiritualist
         crewRelationships: [{ id: 'or1', companionName: 'Dex', relationshipTag: 'watches my back' }],
         specials: [tag('os1', OS.special, { isActive: true })],
      },
   };
   return {
      id: 'os1', name: OS.mercName, game: 'OTHERSCAPE', journals: [],
      cards: [theme, crew, loadout, merc],
      sheetLayout: [
         { kind: 'card', id: theme.id },
         { kind: 'card', id: crew.id },
         { kind: 'card', id: loadout.id },
         { kind: 'card', id: merc.id },
      ],
      trackers: { statuses: [], storyTags: [], storyThemes: [] },
   };
}

/** Extracts the concatenated text of every page of a PDF buffer via pdf.js. */
async function extractAllText(data: Uint8Array): Promise<string> {
   const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
   const task = pdfjs.getDocument({ data });
   const doc = await task.promise;
   try {
      const parts: string[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
         const page = await doc.getPage(n);
         const content = await page.getTextContent();
         parts.push(content.items.map((it) => ('str' in it ? it.str : '')).join(' '));
      }
      return parts.join('\n');
   } finally {
      await task.destroy();
   }
}

describe('City of Mist + Otherscape PDF selectable text', () => {
   it('renders a full City of Mist character with real, extractable text', async () => {
      const buffer = await renderToBuffer(<CharacterPdfDocument character={makeCityCharacter()} portraitUri={null} />);
      const text = (await extractAllText(new Uint8Array(buffer))).replace(/\s+/g, ' ').toLowerCase();
      expect(text).toContain(CITY.themeTag.toLowerCase());
      expect(text).toContain(CITY.riftName.toLowerCase());
      expect(text).toContain(CITY.nemesis.toLowerCase());
   }, 30000);

   it('renders a full Otherscape character with real, extractable text', async () => {
      const buffer = await renderToBuffer(<CharacterPdfDocument character={makeOtherscapeCharacter()} portraitUri={null} />);
      const text = (await extractAllText(new Uint8Array(buffer))).replace(/\s+/g, ' ').toLowerCase();
      expect(text).toContain(OS.themeTag.toLowerCase());
      expect(text).toContain(OS.gear.toLowerCase());
      expect(text).toContain(OS.mercName.toLowerCase());
      expect(text).toContain(OS.special.toLowerCase());
      // The essence hexagon's resolved name + a vertex label render as real SVG text.
      expect(text).toContain(OS.essence.toLowerCase());
   }, 30000);
});
