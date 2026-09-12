// LEGENDS fellowship card (GROUP_THEME): the group's shared theme. Same body as a theme card (main tag +
// power/weakness + quest + tracks, improvements on the back), titled "Fellowship Theme", no themebook/type.

import { CardFace } from './PdfCardParts';
import { ThemeFront, ImprovementsBody } from './LegendsThemeView';
import { FELLOWSHIP } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, LegendsFellowshipDetails } from '@/lib/types/character';

const TITLE = 'Fellowship Theme';

export function LegendsFellowshipFront({ card }: { card: Card }) {
   const details = card.details as LegendsFellowshipDetails;
   return (
      <CardFace title={TITLE} header={FELLOWSHIP.header} headerFg={FELLOWSHIP.headerFg} accent={FELLOWSHIP.accent}>
         <ThemeFront details={details} palette={FELLOWSHIP} />
      </CardFace>
   );
}

export function LegendsFellowshipBack({ card }: { card: Card }) {
   const details = card.details as LegendsFellowshipDetails;
   return (
      <CardFace title={TITLE} header={FELLOWSHIP.header} headerFg={FELLOWSHIP.headerFg} accent={FELLOWSHIP.accent}>
         <ImprovementsBody improvements={details.improvements} />
      </CardFace>
   );
}
