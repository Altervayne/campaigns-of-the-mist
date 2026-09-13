// LEGENDS hero card (CHARACTER_CARD): front = name, relationships table, promise, quintessences;
// back = backpack. Promise/Quintessences are footer-anchored so the block sits at the card's base.

import { View, Text } from '@react-pdf/renderer';
import { CardFace, Pips, TagRow, BlandRow } from './PdfCardParts';
import { useSurfaceStyles } from './surfaceStyles';
import { HERO } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, LegendsHeroDetails } from '@/lib/types/character';

export function HeroFront({ card }: { card: Card }) {
   const styles = useSurfaceStyles();
   const details = card.details as LegendsHeroDetails;
   return (
      <CardFace title="Hero Card" header={HERO.header} headerFg={HERO.headerFg} accent={HERO.accent}>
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
               <Pips label="Promise" count={details.promise} max={5} color={HERO.accent} />
            </View>
            <Text style={styles.sectionLabel}>Quintessences</Text>
            {details.quintessences.map((q) => (
               <BlandRow key={q.id} name={q.name} />
            ))}
         </View>
      </CardFace>
   );
}

export function HeroBack({ card }: { card: Card }) {
   const styles = useSurfaceStyles();
   const details = card.details as LegendsHeroDetails;
   return (
      <CardFace title="Hero Card" header={HERO.header} headerFg={HERO.headerFg} accent={HERO.accent}>
         <Text style={styles.sectionBand}>Backpack</Text>
         <View style={styles.body}>
            {details.backpack.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} />
            ))}
         </View>
      </CardFace>
   );
}
