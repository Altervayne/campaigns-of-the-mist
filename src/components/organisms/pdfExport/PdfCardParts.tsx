// Shared face primitives for the PDF card views: the framed face with its colored header band, the pip
// track, and the zebra tag / bland rows. Each view composes these so the card chrome stays identical.

import { View, Text } from '@react-pdf/renderer';
import { useSurfaceStyles } from './surfaceStyles';
import type { Tag } from '@/lib/types/character';

/** A framed card face with a colored header band, matching the on-screen card header. Header colors are
 *  per-type props; the body surface comes from context. */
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
   const styles = useSurfaceStyles();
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
   const styles = useSurfaceStyles();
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
   const styles = useSurfaceStyles();
   const even = index % 2 === 0;
   const zebra = weakness
      ? even ? styles.tagRowWeakEven : styles.tagRowWeakOdd
      : even ? styles.tagRowEven : styles.tagRowOdd;
   return (
      <Text
         style={[
            styles.tagRow,
            zebra,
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
   const styles = useSurfaceStyles();
   return <Text style={styles.blandRow}>{name}</Text>;
}
