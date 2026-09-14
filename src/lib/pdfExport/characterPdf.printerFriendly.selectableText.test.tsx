// Printer-friendly export: the document rendered with printerFriendly still carries real, selectable text (not
// a rasterized image) for a dark-surface Otherscape character and a Legends one, proving the white-paper
// variant renders every card. Also exercises renderCharacterPdf's printerFriendly option end to end.

import { describe, it, expect } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { CharacterPdfDocument } from '@/components/organisms/pdfExport/CharacterPdfDocument';
import { renderCharacterPdf } from './renderCharacterPdf';
import type { Character } from '@/lib/types/character';

function tag(id: string, name: string, extra?: { isActive?: boolean; isScratched?: boolean }) {
   return { id, name, isActive: extra?.isActive ?? false, isScratched: extra?.isScratched ?? false };
}

const LEGENDS = { theme: 'The Wandering Blade', hero: 'Aria Sunder' } as const;

function makeLegendsCharacter(): Character {
   const theme = {
      id: 'lg-theme', title: 'Blade', isFlipped: false, cardType: 'CHARACTER_THEME' as const,
      details: {
         game: 'LEGENDS' as const, themebook: 'The Blade', themeType: 'Origin' as const,
         abandon: 0, improve: 1, milestone: 0,
         mainTag: tag('lt-main', LEGENDS.theme, { isActive: true }),
         powerTags: [tag('lt-p1', 'Never misses', { isActive: true })],
         weaknessTags: [tag('lt-w1', 'Restless')],
         quest: 'Find the one who forged it.',
         improvements: [{ id: 'lt-i1', name: 'Second wind' }],
      },
   };
   const hero = {
      id: 'lg-hero', title: LEGENDS.hero, isFlipped: false, cardType: 'CHARACTER_CARD' as const,
      details: {
         game: 'LEGENDS' as const, characterName: LEGENDS.hero,
         fellowshipRelationships: [{ id: 'fr1', companionName: 'Bram', relationshipTag: 'shield-brother' }],
         promise: 2,
         quintessences: [{ id: 'q1', name: 'A borrowed name' }],
         backpack: [tag('bp1', 'Rope and hooks')],
      },
   };
   return {
      id: 'lg1', name: LEGENDS.hero, game: 'LEGENDS', journals: [],
      cards: [theme, hero],
      sheetLayout: [{ kind: 'card', id: theme.id }, { kind: 'card', id: hero.id }],
      trackers: {
         statuses: [{ id: 's1', name: 'Winded', trackerType: 'STATUS', tiers: [true, false, false, false, false, false] }],
         storyTags: [],
         storyThemes: [],
      },
   };
}

const OS = { theme: 'Neon Oracle', merc: 'Nyx Vega', special: 'Ghost Protocol' } as const;

function makeOtherscapeCharacter(): Character {
   const theme = {
      id: 'os-theme', title: 'Oracle', isFlipped: false, cardType: 'CHARACTER_THEME' as const,
      details: {
         game: 'OTHERSCAPE' as const, themebook: 'The Augur', themeType: 'Mythos' as const,
         attention: 2, fadeOrCrack: 1,
         mainTag: tag('ot-main', OS.theme, { isActive: true }),
         powerTags: [tag('ot-p1', 'Read the datastream', { isActive: true })],
         weaknessTags: [tag('ot-w1', 'Haunted by futures')],
         mystery: 'Whose voice is in the noise?',
         improvements: [{ id: 'ot-i1', name: 'Deeper sight' }],
      },
   };
   const merc = {
      id: 'os-merc', title: OS.merc, isFlipped: false, cardType: 'CHARACTER_CARD' as const,
      details: {
         game: 'OTHERSCAPE' as const, characterName: OS.merc,
         essence: { mythos: 1, self: 1, noise: 0 },
         crewRelationships: [{ id: 'or1', companionName: 'Dex', relationshipTag: 'watches my back' }],
         specials: [tag('os1', OS.special, { isActive: true })],
      },
   };
   return {
      id: 'os1', name: OS.merc, game: 'OTHERSCAPE', journals: [],
      cards: [theme, merc],
      sheetLayout: [{ kind: 'card', id: theme.id }, { kind: 'card', id: merc.id }],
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

describe('printer-friendly PDF selectable text', () => {
   it('renders a Legends character in printer-friendly mode with real, extractable text', async () => {
      const buffer = await renderToBuffer(<CharacterPdfDocument character={makeLegendsCharacter()} portraitUri={null} printerFriendly />);
      const text = (await extractAllText(new Uint8Array(buffer))).replace(/\s+/g, ' ').toLowerCase();
      expect(text).toContain(LEGENDS.theme.toLowerCase());
      expect(text).toContain(LEGENDS.hero.toLowerCase());
      expect(text).toContain('winded');
   }, 30000);

   it('renders a dark-surface Otherscape character in printer-friendly mode with real, extractable text', async () => {
      const buffer = await renderToBuffer(<CharacterPdfDocument character={makeOtherscapeCharacter()} portraitUri={null} printerFriendly />);
      const text = (await extractAllText(new Uint8Array(buffer))).replace(/\s+/g, ' ').toLowerCase();
      expect(text).toContain(OS.theme.toLowerCase());
      expect(text).toContain(OS.merc.toLowerCase());
      expect(text).toContain(OS.special.toLowerCase());
   }, 30000);

   it('renderCharacterPdf yields a non-empty blob for the printer-friendly option', async () => {
      const blob = await renderCharacterPdf(makeOtherscapeCharacter(), { printerFriendly: true });
      expect(blob).toBeInstanceOf(Blob);
      expect(blob.size).toBeGreaterThan(0);
   }, 30000);
});
