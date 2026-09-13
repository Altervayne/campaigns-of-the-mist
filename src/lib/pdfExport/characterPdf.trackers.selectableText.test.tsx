// The trackers section must render as its own page with real, selectable text: a character carrying statuses,
// story tags, and story themes extracts the status name, the story-tag name, and the story-theme main-tag
// back out of the generated PDF. Also exercises the City and Otherscape tracker surfaces without throwing.

import { describe, it, expect } from 'vitest';
import { renderToBuffer } from '@react-pdf/renderer';
import { CharacterPdfDocument } from '@/components/organisms/pdfExport/CharacterPdfDocument';
import type { Character } from '@/lib/types/character';
import type { GameSystem } from '@/lib/types/drawer';

const TRACKERS = {
   status: 'Bleeding Out',
   storyTag: 'Cornered and desperate',
   storyTheme: 'The Weight of the Crown',
} as const;

/** A trackers-only character (no cards) for the given game; the trackers page is the whole document. */
function makeTrackerCharacter(game: GameSystem): Character {
   return {
      id: `trk-${game}`, name: `Tracker Test ${game}`, game, cards: [], journals: [], sheetLayout: [],
      trackers: {
         statuses: [{ id: 's1', name: TRACKERS.status, trackerType: 'STATUS', tiers: [true, true, false, false, false, false] }],
         storyTags: [
            { id: 'st1', name: TRACKERS.storyTag, trackerType: 'STORY_TAG', isScratched: false },
            { id: 'st2', name: 'A debt long overdue', trackerType: 'STORY_TAG', isScratched: true, isWeakness: true },
         ],
         storyThemes: [{
            id: 'sth1', name: TRACKERS.storyTheme, trackerType: 'STORY_THEME',
            mainTag: { id: 'mt1', name: TRACKERS.storyTheme, isActive: true, isScratched: false },
            powerTags: [{ id: 'pt1', name: 'Command respect', isActive: true, isScratched: false }],
            weaknessTags: [{ id: 'wt1', name: 'Bound by duty', isActive: false, isScratched: false }],
         }],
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

describe('trackers section PDF selectable text', () => {
   it('renders statuses, story tags, and story themes as real, extractable text', async () => {
      const buffer = await renderToBuffer(<CharacterPdfDocument character={makeTrackerCharacter('LEGENDS')} portraitUri={null} />);
      const text = (await extractAllText(new Uint8Array(buffer))).replace(/\s+/g, ' ').toLowerCase();
      expect(text).toContain(TRACKERS.status.toLowerCase());
      expect(text).toContain(TRACKERS.storyTag.toLowerCase());
      // The main-tag band renders uppercased; the comparison is case-insensitive, proving it is real text.
      expect(text).toContain(TRACKERS.storyTheme.toLowerCase());
   }, 30000);

   it('renders the City of Mist and Otherscape tracker surfaces without throwing', async () => {
      for (const game of ['CITY_OF_MIST', 'OTHERSCAPE'] as const) {
         const buffer = await renderToBuffer(<CharacterPdfDocument character={makeTrackerCharacter(game)} portraitUri={null} />);
         const text = (await extractAllText(new Uint8Array(buffer))).replace(/\s+/g, ' ').toLowerCase();
         expect(text).toContain(TRACKERS.status.toLowerCase());
         expect(text).toContain(TRACKERS.storyTheme.toLowerCase());
      }
   }, 30000);
});
