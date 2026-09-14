// Fallback face for a card type whose PDF layout isn't implemented yet (City of Mist / Otherscape, until
// their slices land). A styled single face so a mixed character still exports without crashing.

import { View, Text } from '@react-pdf/renderer';
import { CardFace } from './PdfCardParts';
import { useSurfaceStyles, usePrinterFriendly } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { INK, HEADER_FG, mix, PAPER, LIGHT, toPrinterFriendly, type CardTypeStyle } from '@/lib/pdfExport/pdfExportPalettes';

// The placeholder header is a neutral dark band; its accent is the shared ink, so it needs no game palette.
const COLOR_STYLE: CardTypeStyle = { surface: LIGHT, palette: { header: mix(INK, PAPER, 0.15), headerFg: HEADER_FG, accent: INK } };

function PlaceholderBody({ title }: { title: string }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title={title || 'Card'} header={COLOR_STYLE.palette.header} headerFg={COLOR_STYLE.palette.headerFg} accent={COLOR_STYLE.palette.accent}>
         <View style={styles.placeholderBody}>
            <Text style={styles.placeholderText}>PDF view coming for this card type.</Text>
         </View>
      </CardFace>
   );
}

export function PlaceholderCard({ title }: { title: string }) {
   const { surface } = usePrinterFriendly() ? toPrinterFriendly(COLOR_STYLE) : COLOR_STYLE;
   return (
      <SurfaceProvider surface={surface}>
         <PlaceholderBody title={title} />
      </SurfaceProvider>
   );
}
