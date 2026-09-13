// Story-theme tracker print-view: a compact theme card whose header IS the main-tag band (centered bold main
// tag, active underlined / scratched struck), followed by the power tags then the weakness tags as the usual
// zebra tag rows. No pip tracks or legend line, matching the on-screen widget.

import { View, Text } from '@react-pdf/renderer';
import { TagRow } from '../PdfCardParts';
import { useSurface, useSurfaceStyles } from '../surfaceStyles';
import { mix } from '@/lib/pdfExport/pdfExportPalettes';
import type { StoryThemeTracker } from '@/lib/types/character';
import type { TrackerPalette } from '@/lib/pdfExport/pdfExportPalettes';

export function StoryThemeWidget({ storyTheme, palette }: { storyTheme: StoryThemeTracker; palette: TrackerPalette }) {
   const styles = useSurfaceStyles();
   const surface = useSurface();
   const main = storyTheme.mainTag;
   return (
      <View style={styles.storyThemeWidget} wrap={false}>
         <View style={[styles.storyThemeHeader, { backgroundColor: palette.header, borderBottomColor: mix(palette.accent, surface.paper, 0.4) }]}>
            <Text
               style={[
                  styles.storyThemeMainTag,
                  { color: palette.headerFg },
                  main.isScratched ? styles.storyThemeMainTagScratched : main.isActive ? styles.storyThemeMainTagActive : {},
               ]}
            >
               {main.name}
            </Text>
         </View>
         <View style={styles.body}>
            {storyTheme.powerTags.map((tag, i) => (
               <TagRow key={tag.id} tag={tag} index={i} />
            ))}
            {storyTheme.weaknessTags.map((tag, i) => (
               <TagRow key={tag.id} tag={tag} index={i} weakness />
            ))}
         </View>
      </View>
   );
}
