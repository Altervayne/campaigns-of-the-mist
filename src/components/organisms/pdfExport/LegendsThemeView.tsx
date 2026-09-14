// LEGENDS theme card (CHARACTER_THEME): front = main tag + power/weakness lists + quest + tracks;
// back = special improvements. Bands are colored by the theme type. ThemeFront / ImprovementsBody are the
// shared bodies the fellowship card reuses.

import { View, Text } from '@react-pdf/renderer';
import { CardFace, Pips, TagRow, BlandRow } from './PdfCardParts';
import { useSurface, useSurfaceStyles, usePrinterFriendly } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { resolveThemePalette, toPrinterFriendly, LIGHT, mix, type CardTypeStyle, type TypePalette } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, LegendsThemeDetails } from '@/lib/types/character';

// The front-face fields a theme and a fellowship share (the fellowship drops themebook/themeType only).
type ThemeBody = Pick<LegendsThemeDetails, 'mainTag' | 'powerTags' | 'weaknessTags' | 'quest' | 'abandon' | 'improve' | 'milestone'>;

/** The shared theme body (main-tag band, power/weakness rows, quest, tracks) — reused by the fellowship view. */
export function ThemeFront({ details, palette }: { details: ThemeBody; palette: TypePalette }) {
   const styles = useSurfaceStyles();
   const surface = useSurface();
   const main = details.mainTag;
   return (
      <>
         <Text style={styles.legend}>
            Power {'•'} <Text style={styles.legendWeak}>Weakness</Text>
         </Text>

         <View style={[styles.mainTagBand, { borderColor: mix(palette.accent, surface.paper, 0.4) }]}>
            <Text
               style={[
                  styles.mainTag,
                  main.isScratched ? styles.mainTagScratched : main.isActive ? styles.mainTagActive : {},
               ]}
            >
               {main.name}
            </Text>
         </View>

         <View style={styles.body}>
            {details.powerTags.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} />
            ))}
            {details.weaknessTags.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} weakness />
            ))}
         </View>

         {details.quest && (
            <View>
               <Text style={styles.questLabel}>Quest</Text>
               <Text style={styles.questText}>{details.quest}</Text>
            </View>
         )}

         <View style={styles.tracksRow}>
            <Pips label="Abandon" count={details.abandon} color={palette.accent} />
            <Pips label="Improve" count={details.improve} color={palette.accent} />
            <Pips label="Milestone" count={details.milestone} color={palette.accent} />
         </View>
      </>
   );
}

/** The shared improvements body (theme + fellowship back face). */
export function ImprovementsBody({ improvements }: { improvements: { id: string; name: string }[] }) {
   const styles = useSurfaceStyles();
   return (
      <>
         <Text style={styles.sectionBand}>Special Improvements</Text>
         <View style={styles.body}>
            {improvements.map((imp) => (
               <BlandRow key={imp.id} name={imp.name} />
            ))}
         </View>
      </>
   );
}

export function LegendsThemeFront({ card }: { card: Card }) {
   const details = card.details as LegendsThemeDetails;
   const colorStyle: CardTypeStyle = { surface: LIGHT, palette: resolveThemePalette(details.themeType) };
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={details.themebook} type={details.themeType} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ThemeFront details={details} palette={palette} />
         </CardFace>
      </SurfaceProvider>
   );
}

export function LegendsThemeBack({ card }: { card: Card }) {
   const details = card.details as LegendsThemeDetails;
   const colorStyle: CardTypeStyle = { surface: LIGHT, palette: resolveThemePalette(details.themeType) };
   const { surface, palette } = usePrinterFriendly() ? toPrinterFriendly(colorStyle) : colorStyle;
   return (
      <SurfaceProvider surface={surface}>
         <CardFace title={details.themebook} type={details.themeType} header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
            <ImprovementsBody improvements={details.improvements} />
         </CardFace>
      </SurfaceProvider>
   );
}
