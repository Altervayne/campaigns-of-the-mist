// City of Mist theme (CHARACTER_THEME) and crew (GROUP_THEME) cards. Both print on light paper and share the
// generic theme body + a Special Improvements back. The theme footer is the Mystery (Mythos) / Identity
// (Logos) text with Attention + Fade/Crack tracks; the crew footer is Identity with Attention + Crack.

import { CardFace } from './PdfCardParts';
import { GenericThemeFront } from './GenericThemeView';
import { ImprovementsBody } from './LegendsThemeView';
import { SurfaceProvider } from './SurfaceProvider';
import { usePrinterFriendly } from './surfaceStyles';
import { resolveCityThemeStyle, toPrinterFriendly, CITY_CREW } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, CityThemeDetails, CityCrewDetails } from '@/lib/types/character';

export function CityThemeFront({ card }: { card: Card }) {
   const details = card.details as CityThemeDetails;
   const colorStyle = resolveCityThemeStyle(details.themeType);
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
   const footerLabel = details.themeType === 'Mythos' ? 'Mystery' : 'Identity';
   const decayLabel = details.themeType === 'Mythos' ? 'Fade' : 'Crack';
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={details.themebook} type={details.themeType} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <GenericThemeFront
               details={details}
               surface={surface}
               palette={palette}
               footerLabel={footerLabel}
               footerText={details.mystery ?? ''}
               tracks={[
                  { label: 'Attention', count: details.attention },
                  { label: decayLabel, count: details.fadeOrCrack },
               ]}
            />
         </CardFace>
      </SurfaceProvider>
   );
}

export function CityThemeBack({ card }: { card: Card }) {
   const details = card.details as CityThemeDetails;
   const colorStyle = resolveCityThemeStyle(details.themeType);
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={details.themebook} type={details.themeType} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ImprovementsBody improvements={details.improvements} />
         </CardFace>
      </SurfaceProvider>
   );
}

export function CityCrewFront({ card }: { card: Card }) {
   const details = card.details as CityCrewDetails;
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(CITY_CREW) : CITY_CREW;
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
                  { label: 'Attention', count: details.attention },
                  { label: 'Crack', count: details.crack },
               ]}
            />
         </CardFace>
      </SurfaceProvider>
   );
}

export function CityCrewBack({ card }: { card: Card }) {
   const details = card.details as CityCrewDetails;
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(CITY_CREW) : CITY_CREW;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title="Crew Theme" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ImprovementsBody improvements={details.improvements} />
         </CardFace>
      </SurfaceProvider>
   );
}
