// Fallback face for a card type whose PDF layout isn't implemented yet (City of Mist / Otherscape, until
// their slices land). A styled single face so a mixed character still exports without crashing.

import { View, Text } from '@react-pdf/renderer';
import { CardFace } from './PdfCardParts';
import { useSurfaceStyles } from './surfaceStyles';
import { INK, HEADER_FG, mix, PAPER } from '@/lib/pdfExport/pdfExportPalettes';

export function PlaceholderCard({ title }: { title: string }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title={title || 'Card'} header={mix(INK, PAPER, 0.15)} headerFg={HEADER_FG} accent={INK}>
         <View style={styles.placeholderBody}>
            <Text style={styles.placeholderText}>PDF view coming for this card type.</Text>
         </View>
      </CardFace>
   );
}
