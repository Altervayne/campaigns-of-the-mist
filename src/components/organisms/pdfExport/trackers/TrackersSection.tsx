// The flowing trackers section: the character's statuses, then story tags, then story themes, each a wrapping
// row of widgets at their natural sizes under a muted group label. Rendered on its own landscape page; empty
// groups render nothing. The whole section rides the tracker surface for the character's game.

import { View, Text } from '@react-pdf/renderer';
import { SurfaceProvider } from '../SurfaceProvider';
import { useSurfaceStyles, usePrinterFriendly } from '../surfaceStyles';
import { StatusWidget } from './StatusWidget';
import { StoryTagWidget } from './StoryTagWidget';
import { StoryThemeWidget } from './StoryThemeWidget';
import { resolveTrackerPrintStyle, toPrinterFriendlyTracker } from '@/lib/pdfExport/pdfExportPalettes';
import type { TrackerPrintStyle } from '@/lib/pdfExport/pdfExportPalettes';
import type { Character } from '@/lib/types/character';

/** The groups, read under the surface provider so every widget resolves the tracker surface. */
function TrackerGroups({ character, style }: { character: Character; style: TrackerPrintStyle }) {
   const styles = useSurfaceStyles();
   const { statuses, storyTags, storyThemes } = character.trackers;
   return (
      <View style={styles.trackersColumn}>
         {statuses.length > 0 && (
            <View style={styles.trackerGroup}>
               <Text style={styles.trackerGroupLabel}>Statuses</Text>
               <View style={styles.trackerRow}>
                  {statuses.map((s) => (
                     <StatusWidget key={s.id} status={s} palette={style.status} />
                  ))}
               </View>
            </View>
         )}
         {storyTags.length > 0 && (
            <View style={styles.trackerGroup}>
               <Text style={styles.trackerGroupLabel}>Story Tags</Text>
               <View style={styles.trackerRow}>
                  {storyTags.map((t) => (
                     <StoryTagWidget key={t.id} storyTag={t} palette={style.storyTag} />
                  ))}
               </View>
            </View>
         )}
         {storyThemes.length > 0 && (
            <View style={styles.trackerGroup}>
               <Text style={styles.trackerGroupLabel}>Story Themes</Text>
               <View style={styles.trackerRow}>
                  {storyThemes.map((t) => (
                     <StoryThemeWidget key={t.id} storyTheme={t} palette={style.storyTheme} />
                  ))}
               </View>
            </View>
         )}
      </View>
   );
}

export function TrackersSection({ character }: { character: Character }) {
   const colorStyle = resolveTrackerPrintStyle(character.game);
   const style = usePrinterFriendly() ? toPrinterFriendlyTracker(colorStyle) : colorStyle;
   return (
      <SurfaceProvider surface={style.surface}>
         <TrackerGroups character={character} style={style} />
      </SurfaceProvider>
   );
}
