// Portrait card (IMAGE_CARD): a single face holding the sheet portrait. Game-agnostic. A missing portrait
// renders an empty framed plate instead. The registry sizes the face from the image's aspect ratio.

import { View, Image, Text } from '@react-pdf/renderer';
import { useSurfaceStyles, usePrinterFriendly } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { IMAGE, LIGHT, toPrinterFriendly, type CardTypeStyle } from '@/lib/pdfExport/pdfExportPalettes';

const COLOR_STYLE: CardTypeStyle = { surface: LIGHT, palette: IMAGE };

function PortraitBody({ dataUri }: { dataUri: string | null }) {
   const styles = useSurfaceStyles();
   return (
      <View style={[styles.card, { borderColor: IMAGE.accent }]}>
         {dataUri ? (
            <Image style={styles.portraitImg} src={dataUri} />
         ) : (
            <View style={styles.portraitEmpty}>
               <Text style={styles.portraitEmptyText}>No Portrait</Text>
            </View>
         )}
         <Text style={[styles.portraitCaption, { backgroundColor: IMAGE.header, color: IMAGE.headerFg }]}>Portrait</Text>
      </View>
   );
}

export function PortraitCard({ dataUri }: { dataUri: string | null }) {
   const { surface } = usePrinterFriendly() ? toPrinterFriendly(COLOR_STYLE) : COLOR_STYLE;
   return (
      <SurfaceProvider surface={surface}>
         <PortraitBody dataUri={dataUri} />
      </SurfaceProvider>
   );
}
