// The key regression guard: a generated LEGENDS character PDF must carry REAL selectable text, not a
// rasterized image. Renders the document, re-parses it with pdf.js, and asserts known strings extract back.

import { describe, it, expect } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { CharacterPdfDocument } from '@/components/organisms/pdfExport/CharacterPdfDocument';
import type { Character } from '@/lib/types/character';

const EXPECTED = {
   name: 'Bramblewick Thistledown',
   mainTag: 'Hedge-Witch of the Ninefold Grove',
   quest: 'Return the stolen spring to the Grove before the last frost takes root.',
   status: 'Wounded',
} as const;

function makeCharacter(): Character {
   const portrait = { id: 'c-portrait', title: 'Portrait', isFlipped: false, cardType: 'IMAGE_CARD' as const, details: { game: 'NEUTRAL' as const, assetId: null, fit: 'cover' as const, width: 300, height: 400 } };
   const hero = {
      id: 'c-hero', title: EXPECTED.name, isFlipped: false, cardType: 'CHARACTER_CARD' as const,
      details: {
         game: 'LEGENDS' as const, characterName: EXPECTED.name, promise: 3,
         quintessences: [{ id: 'q1', name: 'A voice that calms wild things' }],
         backpack: [{ id: 'b1', name: 'Bundle of dried moonwort', isActive: true, isScratched: false }],
         fellowshipRelationships: [{ id: 'f1', companionName: 'Corvin Ashgrove', relationshipTag: 'owes me his life' }],
      },
   };
   const theme = {
      id: 'c-theme', title: 'The Ninefold Grove', isFlipped: false, cardType: 'CHARACTER_THEME' as const,
      details: {
         game: 'LEGENDS' as const, themebook: 'The Enchanted', themeType: 'Origin' as const,
         abandon: 1, improve: 2, milestone: 0,
         mainTag: { id: 't-main', name: EXPECTED.mainTag, isActive: true, isScratched: false },
         powerTags: [{ id: 't-p1', name: 'Coax roots and vines', isActive: true, isScratched: false }],
         weaknessTags: [{ id: 't-w1', name: 'Bound to the Grove', isActive: false, isScratched: false }],
         quest: EXPECTED.quest,
         improvements: [{ id: 't-i1', name: 'Walk unseen among trees' }],
      },
   };
   return {
      id: 'c1', name: EXPECTED.name, game: 'LEGENDS', cards: [portrait, hero, theme], journals: [],
      // A journal reference interleaved in the layout proves the assembler skips journals without crashing.
      sheetLayout: [
         { kind: 'card', id: portrait.id },
         { kind: 'card', id: hero.id },
         { kind: 'journal', id: 'journal-not-exported' },
         { kind: 'card', id: theme.id },
      ],
      trackers: {
         statuses: [{ id: 's1', name: EXPECTED.status, trackerType: 'STATUS', tiers: [true, true, false] }],
         storyTags: [],
         storyThemes: [],
      },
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

describe('character PDF selectable text', () => {
   it('renders known strings as real, extractable text', async () => {
      const buffer = await renderToBuffer(<CharacterPdfDocument character={makeCharacter()} portraitUri={null} />);
      const text = await extractAllText(new Uint8Array(buffer));
      // Headers render uppercased, so compare case-insensitively; the proof is the text is real, not an image.
      const haystack = text.replace(/\s+/g, ' ').toLowerCase();

      expect(haystack).toContain(EXPECTED.name.toLowerCase());
      expect(haystack).toContain(EXPECTED.mainTag.toLowerCase());
      expect(haystack).toContain(EXPECTED.quest.toLowerCase());
      expect(haystack).toContain(EXPECTED.status.toLowerCase());
   }, 30000);
});
