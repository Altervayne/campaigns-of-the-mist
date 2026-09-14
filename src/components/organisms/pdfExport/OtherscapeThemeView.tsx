// Otherscape theme (CHARACTER_THEME) and crew (GROUP_THEME) cards. Both print on their dark paper with light
// ink and share the generic theme body + a Special Improvements back. The theme footer is the Ritual (Mythos)
// / Identity (Self) / Itch (Noise) text with Upgrade + Decay tracks; the crew footer is Identity with Upgrade
// + Decay.

import { CardFace } from './PdfCardParts';
import { GenericThemeFront } from './GenericThemeView';
import { ImprovementsBody } from './LegendsThemeView';
import { SurfaceProvider } from './SurfaceProvider';
import { usePrinterFriendly } from './surfaceStyles';
import { resolveOtherscapeThemeStyle, toPrinterFriendly, OS_CREW } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, OtherscapeThemeDetails, OtherscapeCrewDetails, OtherscapeThemeType } from '@/lib/types/character';

const RITUAL_LABEL: Record<OtherscapeThemeType, string> = { Mythos: 'Ritual', Self: 'Identity', Noise: 'Itch' };

export function OtherscapeThemeFront({ card }: { card: Card }) {
   const details = card.details as OtherscapeThemeDetails;
   const colorStyle = resolveOtherscapeThemeStyle(details.themeType);
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={details.themebook} type={details.themeType} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <GenericThemeFront
               details={details}
               surface={surface}
               palette={palette}
               footerLabel={RITUAL_LABEL[details.themeType] ?? 'Ritual'}
               footerText={details.mystery ?? ''}
               tracks={[
                  { label: 'Upgrade', count: details.attention },
                  { label: 'Decay', count: details.fadeOrCrack },
               ]}
            />
         </CardFace>
      </SurfaceProvider>
   );
}

export function OtherscapeThemeBack({ card }: { card: Card }) {
   const details = card.details as OtherscapeThemeDetails;
   const colorStyle = resolveOtherscapeThemeStyle(details.themeType);
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={details.themebook} type={details.themeType} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ImprovementsBody improvements={details.improvements} />
         </CardFace>
      </SurfaceProvider>
   );
}

export function OtherscapeCrewFront({ card }: { card: Card }) {
   const details = card.details as OtherscapeCrewDetails;
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(OS_CREW) : OS_CREW;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title="Crew Theme" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <GenericThemeFront
               details={details}
               surface={surface}
               palette={palette}
               footerLabel="Identity"
               footerText={details.identity ?? ''}
               tracks={[
                  { label: 'Upgrade', count: details.attention },
                  { label: 'Decay', count: details.crack },
               ]}
            />
         </CardFace>
      </SurfaceProvider>
   );
}

export function OtherscapeCrewBack({ card }: { card: Card }) {
   const details = card.details as OtherscapeCrewDetails;
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(OS_CREW) : OS_CREW;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title="Crew Theme" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ImprovementsBody improvements={details.improvements} />
         </CardFace>
      </SurfaceProvider>
   );
}
