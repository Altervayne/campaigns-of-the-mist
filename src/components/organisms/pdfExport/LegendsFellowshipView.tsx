// LEGENDS fellowship card (GROUP_THEME): the group's shared theme. Same body as a theme card (main tag +
// power/weakness + quest + tracks, improvements on the back), titled "Fellowship Theme", no themebook/type.

import { CardFace } from './PdfCardParts';
import { ThemeFront, ImprovementsBody } from './LegendsThemeView';
import { SurfaceProvider } from './SurfaceProvider';
import { usePrinterFriendly } from './surfaceStyles';
import { FELLOWSHIP, LIGHT, toPrinterFriendly, type CardTypeStyle } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, LegendsFellowshipDetails } from '@/lib/types/character';

const TITLE = 'Fellowship Theme';
const COLOR_STYLE: CardTypeStyle = { surface: LIGHT, palette: FELLOWSHIP };

export function LegendsFellowshipFront({ card }: { card: Card }) {
   const details = card.details as LegendsFellowshipDetails;
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(COLOR_STYLE) : COLOR_STYLE;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={TITLE} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ThemeFront details={details} palette={palette} />
         </CardFace>
      </SurfaceProvider>
   );
}

export function LegendsFellowshipBack({ card }: { card: Card }) {
   const details = card.details as LegendsFellowshipDetails;
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(COLOR_STYLE) : COLOR_STYLE;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={TITLE} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ImprovementsBody improvements={details.improvements} />
         </CardFace>
      </SurfaceProvider>
   );
}
