// Shared face primitives for the PDF card views: the framed face with its colored header band, the pip
// track, and the zebra tag / bland rows. Each view composes these so the card chrome stays identical.

import { View, Text } from '@react-pdf/renderer';
import { styles } from './pdfStyles';
import { PAPER, INK, DESTRUCTIVE, mix } from '@/lib/pdfExport/pdfExportPalettes';
import type { Tag } from '@/lib/types/character';

/** A framed card face with a colored header band, matching the on-screen card header. */
export function CardFace({
   title,
   type,
   header,
   headerFg,
   accent,
   children,
}: {
   title: string;
   type?: string;
   header: string;
   headerFg: string;
   accent: string;
   children: React.ReactNode;
}) {
   return (
      <View style={[styles.card, { borderColor: accent }]}>
         <View style={[styles.headerBand, { backgroundColor: header }]}>
            <Text style={[styles.headerTitle, { color: headerFg }]}>{title}</Text>
            {type && <Text style={[styles.headerType, { color: headerFg }]}>{type}</Text>}
         </View>
         {children}
      </View>
   );
}

/** One value-pip track (label over pips); filled pips up to `count`. */
export function Pips({ label, count, max = 3, color }: { label: string; count: number; max?: number; color: string }) {
   return (
      <View style={styles.track}>
         <Text style={styles.trackLabel}>{label}</Text>
         <View style={styles.pipsRow}>
            {Array.from({ length: max }, (_, i) => (
               <View
                  key={i}
                  style={[styles.pip, { borderColor: color, backgroundColor: i < count ? color : 'transparent' }]}
               />
            ))}
         </View>
      </View>
   );
}

/** A zebra-striped tag row (power or weakness); scratched (burned) renders struck-through. */
export function TagRow({ tag, index, weakness }: { tag: Tag; index: number; weakness?: boolean }) {
   const even = index % 2 === 0;
   const bg = weakness
      ? mix(PAPER, DESTRUCTIVE, even ? 0.3 : 0.16)
      : mix(PAPER, INK, even ? 0.08 : 0.03);
   return (
      <Text
         style={[
            styles.tagRow,
            { backgroundColor: bg },
            weakness ? styles.tagWeak : {},
            tag.isScratched ? styles.tagScratched : !weakness && tag.isActive ? styles.tagActive : {},
         ]}
      >
         {tag.name}
      </Text>
   );
}

/** A plain bottom-ruled row (quintessences, improvements). */
export function BlandRow({ name }: { name: string }) {
   return <Text style={styles.blandRow}>{name}</Text>;
}

/** A pip row driven by an explicit filled/empty boolean per tier (a status tracker's tiers). */
export function BoolPips({ tiers, color }: { tiers: boolean[]; color: string }) {
   return (
      <View style={styles.pipsRow}>
         {tiers.map((on, i) => (
            <View key={i} style={[styles.pip, { borderColor: color, backgroundColor: on ? color : 'transparent' }]} />
         ))}
      </View>
   );
}
