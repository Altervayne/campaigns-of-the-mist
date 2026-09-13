// The shared theme-card body for the City of Mist and Otherscape theme + crew cards: POWER/WEAKNESS legend,
// main-tag band, power then weakness rows, a footer band (label + text), and a row of pip tracks. The footer
// label/text and the tracks are parameterized so each game's theme and crew card supplies its own.

import { View, Text } from '@react-pdf/renderer';
import { Pips, TagRow } from './PdfCardParts';
import { useSurfaceStyles } from './surfaceStyles';
import { mix, type Surface, type TypePalette } from '@/lib/pdfExport/pdfExportPalettes';
import type { Tag } from '@/lib/types/character';

/** One pip track on the footer row. */
export interface PipTrack {
   label: string;
   count: number;
   max?: number;
}

interface ThemeBody {
   mainTag: Tag;
   powerTags: Tag[];
   weaknessTags: Tag[];
}

export function GenericThemeFront({
   details,
   surface,
   palette,
   footerLabel,
   footerText,
   tracks,
}: {
   details: ThemeBody;
   surface: Surface;
   palette: TypePalette;
   footerLabel: string;
   footerText: string;
   tracks: PipTrack[];
}) {
   const styles = useSurfaceStyles();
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

         <View>
            <Text style={styles.questLabel}>{footerLabel}</Text>
            <Text style={styles.questText}>{footerText}</Text>
         </View>

         <View style={styles.tracksRow}>
            {tracks.map((track) => (
               <Pips key={track.label} label={track.label} count={track.count} max={track.max} color={palette.accent} />
            ))}
         </View>
      </>
   );
}
