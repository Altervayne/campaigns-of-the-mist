// Story-tag tracker print-view: one wide pill holding the tag name. A weakness fills the whole pill from the
// palette's destructive bg/fg; a scratched tag is struck through and dimmed. The on-screen burn control is an
// affordance, so it is omitted here (print shows state, not controls).

import { View, Text } from '@react-pdf/renderer';
import { useSurfaceStyles } from '../surfaceStyles';
import type { StoryTagTracker } from '@/lib/types/character';
import type { TrackerPalette } from '@/lib/pdfExport/pdfExportPalettes';

export function StoryTagWidget({ storyTag, palette }: { storyTag: StoryTagTracker; palette: TrackerPalette }) {
   const styles = useSurfaceStyles();
   const weak = !!storyTag.isWeakness;
   return (
      <View style={[styles.storyTagPill, weak ? { backgroundColor: palette.destructiveBg } : {}]} wrap={false}>
         <Text
            style={[
               styles.storyTagText,
               weak ? { color: palette.destructiveFg } : {},
               storyTag.isScratched ? styles.storyTagScratched : {},
            ]}
         >
            {storyTag.name}
         </Text>
      </View>
   );
}
