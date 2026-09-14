// Assembles a character as open flip-cards, two cards (four faces) per landscape A4 page, in the sheet's
// own layout order (journals are not exported). Each card's faces come from the print-view registry, so the
// document renders whatever card types a real character holds. The trackers follow as their own flowing
// section page (statuses, story tags, story themes), rendered only when the character has any tracker.

import { Document, Page, View } from '@react-pdf/renderer';
import { makeStyles } from './pdfStyles';
import { resolvePdfCardView } from './resolvePdfCardView';
import { TrackersSection } from './trackers/TrackersSection';
import { PrintModeProvider } from './SurfaceProvider';
import { LIGHT } from '@/lib/pdfExport/pdfExportPalettes';
import type { PdfUnit } from './pdfCardView';
import type { Character } from '@/lib/types/character';

// Page-level layout + the parchment desk ground are surface-independent; build them from the light surface.
const styles = makeStyles(LIGHT);

/** Resolves the character's cards into packable units, in sheet-layout order (journals skipped). */
function buildUnits(character: Character, portraitUri: string | null): PdfUnit[] {
   const byId = new Map(character.cards.map((card) => [card.id, card]));
   const ctx = { portraitUri };

   const units: PdfUnit[] = [];
   for (const entry of character.sheetLayout) {
      if (entry.kind !== 'card') continue; // journals are not part of the character-sheet export
      const card = byId.get(entry.id);
      if (!card) continue;
      const view = resolvePdfCardView(card.cardType, character.game);
      units.push({ key: card.id, faces: view.buildFaces(card, ctx) });
   }
   return units;
}

export function CharacterPdfDocument({ character, portraitUri, printerFriendly = false }: { character: Character; portraitUri: string | null; printerFriendly?: boolean }) {
   const units = buildUnits(character, portraitUri);

   // Two units per landscape page.
   const pages: PdfUnit[][] = [];
   for (let i = 0; i < units.length; i += 2) pages.push(units.slice(i, i + 2));

   const { statuses, storyTags, storyThemes } = character.trackers;
   const hasTrackers = statuses.length > 0 || storyTags.length > 0 || storyThemes.length > 0;

   // The print-mode provider must sit inside each <Page>, not between <Document> and <Page> (react-pdf rejects
   // that), so every page carries its own.
   return (
      <Document title={character.name} author="Campaigns of the Mist">
         {pages.map((pageUnits, i) => (
            <Page key={i} size="A4" orientation="landscape" style={styles.page}>
               <PrintModeProvider value={printerFriendly}>
                  {pageUnits.map((unit) => (
                     <View key={unit.key} style={styles.unit}>
                        <View style={styles.faces}>
                           {unit.faces.map((face, idx) => (
                              <View
                                 key={idx}
                                 style={[styles.face, { width: face.w }, idx > 0 ? styles.faceGap : {}]}
                                 wrap={false}
                              >
                                 {face.node}
                              </View>
                           ))}
                        </View>
                     </View>
                  ))}
               </PrintModeProvider>
            </Page>
         ))}

         {hasTrackers && (
            <Page size="A4" orientation="landscape" style={styles.trackersPage}>
               <PrintModeProvider value={printerFriendly}>
                  <TrackersSection character={character} />
               </PrintModeProvider>
            </Page>
         )}
      </Document>
   );
}
