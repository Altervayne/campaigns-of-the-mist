// Status tracker print-view: a header band with the status name over a fixed six-tier track. Each column is a
// zebra wash with a check at the top (shown only when that tier is active) and the tier number at the bottom.
// Mist statuses are always a six-tier track, so all six print regardless of the stored length; what matters is
// which are checked. The check is a drawn SVG mark, not a font glyph, since Helvetica's check coverage is unreliable.

import { View, Text, Svg, Line } from '@react-pdf/renderer';
import { useSurface, useSurfaceStyles } from '../surfaceStyles';
import type { StatusTracker } from '@/lib/types/character';
import type { TrackerPalette } from '@/lib/pdfExport/pdfExportPalettes';

const TIER_COUNT = 6;

/** A small checkmark drawn as two strokes, colored for the body ink. */
function TierCheck({ color }: { color: string }) {
   return (
      <Svg viewBox="0 0 24 24" width={10} height={10}>
         <Line x1="4" y1="12" x2="10" y2="18" stroke={color} strokeWidth={2.5} />
         <Line x1="10" y1="18" x2="20" y2="6" stroke={color} strokeWidth={2.5} />
      </Svg>
   );
}

export function StatusWidget({ status, palette }: { status: StatusTracker; palette: TrackerPalette }) {
   const styles = useSurfaceStyles();
   const surface = useSurface();
   return (
      <View style={styles.statusWidget} wrap={false}>
         <View style={[styles.statusHeader, { backgroundColor: palette.header }]}>
            <Text style={[styles.statusHeaderName, { color: palette.headerFg }]}>{status.name}</Text>
         </View>
         <View style={styles.statusTiers}>
            {Array.from({ length: TIER_COUNT }, (_, i) => (
               <View key={i} style={[styles.statusTier, i % 2 === 0 ? styles.statusTierEven : styles.statusTierOdd]}>
                  <View style={styles.statusTierCheck}>{status.tiers[i] === true && <TierCheck color={surface.ink} />}</View>
                  <Text style={styles.statusTierNum}>{i + 1}</Text>
               </View>
            ))}
         </View>
      </View>
   );
}
