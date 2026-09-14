// LEGENDS hero card (CHARACTER_CARD): front = name, relationships table, promise, quintessences;
// back = backpack. Promise/Quintessences are footer-anchored so the block sits at the card's base.

import { View, Text } from '@react-pdf/renderer';
import { CardFace, Pips, TagRow, BlandRow } from './PdfCardParts';
import { useSurfaceStyles, usePrinterFriendly } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { HERO, LIGHT, toPrinterFriendly, type CardTypeStyle, type TypePalette } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, LegendsHeroDetails } from '@/lib/types/character';

/** The color style (light paper) the hero card resolves; printer-friendly swaps only the paper/ink. */
function useHeroStyle(): CardTypeStyle {
   const colorStyle: CardTypeStyle = { surface: LIGHT, palette: HERO };
   return usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
}

function HeroFrontBody({ details, palette }: { details: LegendsHeroDetails; palette: TypePalette }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title="Hero Card" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.heroName}>{details.characterName}</Text>

         <Text style={styles.sectionBand}>Relationships</Text>
         <View style={styles.fellowHeadRow}>
            <Text style={styles.fellowHeadCell}>Companion</Text>
            <Text style={styles.fellowHeadCell}>Relation</Text>
         </View>
         {details.fellowshipRelationships.map((r) => (
            <View key={r.id} style={styles.fellowRow}>
               <Text style={styles.fellowCell}>{r.companionName}</Text>
               <Text style={styles.fellowCell}>{r.relationshipTag}</Text>
            </View>
         ))}

         <View style={styles.heroSpacer} />

         <View style={styles.heroFooter}>
            <View style={styles.promiseRow}>
               <Pips label="Promise" count={details.promise} max={5} color={palette.accent} />
            </View>
            <Text style={styles.sectionLabel}>Quintessences</Text>
            {details.quintessences.map((q) => (
               <BlandRow key={q.id} name={q.name} />
            ))}
         </View>
      </CardFace>
   );
}

function HeroBackBody({ details, palette }: { details: LegendsHeroDetails; palette: TypePalette }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title="Hero Card" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.sectionBand}>Backpack</Text>
         <View style={styles.body}>
            {details.backpack.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} />
            ))}
         </View>
      </CardFace>
   );
}

export function HeroFront({ card }: { card: Card }) {
   const { surface, palette } = useHeroStyle();
   return (
      <SurfaceProvider surface={surface}>
         <HeroFrontBody details={card.details as LegendsHeroDetails} palette={palette} />
      </SurfaceProvider>
   );
}

export function HeroBack({ card }: { card: Card }) {
   const { surface, palette } = useHeroStyle();
   return (
      <SurfaceProvider surface={surface}>
         <HeroBackBody details={card.details as LegendsHeroDetails} palette={palette} />
      </SurfaceProvider>
   );
}
