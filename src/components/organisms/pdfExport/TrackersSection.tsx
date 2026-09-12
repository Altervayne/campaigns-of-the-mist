// Trackers print-views (game-agnostic). Built after the cards as their own single-face units: a Statuses
// card (name + tier pips), a Story Tags card (zebra rows, scratched struck / weakness red), and one card
// per Story Theme (main-tag band + power/weakness rows, reusing the theme tag rows).

import { View, Text } from '@react-pdf/renderer';
import { CardFace, TagRow, BoolPips } from './PdfCardParts';
import { styles } from './pdfStyles';
import { STATUS, STORY_THEME, PAPER, INK, DESTRUCTIVE, SCRATCH, WEAK_INK, mix } from '@/lib/pdfExport/pdfExportPalettes';
import type { StatusTracker, StoryTagTracker, StoryThemeTracker } from '@/lib/types/character';

export function StatusesCard({ statuses }: { statuses: StatusTracker[] }) {
   return (
      <CardFace title="Statuses" header={STATUS.header} headerFg={STATUS.headerFg} accent={STATUS.accent}>
         <View style={styles.body}>
            {statuses.map((s) => (
               <View key={s.id} style={styles.statusRow}>
                  <Text style={styles.statusName}>{s.name}</Text>
                  <BoolPips tiers={s.tiers} color={STATUS.accent} />
               </View>
            ))}
         </View>
      </CardFace>
   );
}

/** A story tag row: zebra-striped like a theme tag, struck when scratched, red when a weakness. */
function StoryTagRow({ tag, index }: { tag: StoryTagTracker; index: number }) {
   const even = index % 2 === 0;
   const bg = tag.isWeakness
      ? mix(PAPER, DESTRUCTIVE, even ? 0.3 : 0.16)
      : mix(PAPER, INK, even ? 0.08 : 0.03);
   return (
      <Text
         style={[
            styles.tagRow,
            { backgroundColor: bg },
            tag.isWeakness ? { color: WEAK_INK } : {},
            tag.isScratched ? { textDecoration: 'line-through', color: SCRATCH } : {},
         ]}
      >
         {tag.name}
      </Text>
   );
}

export function StoryTagsCard({ storyTags }: { storyTags: StoryTagTracker[] }) {
   return (
      <CardFace title="Story Tags" header={STATUS.header} headerFg={STATUS.headerFg} accent={STATUS.accent}>
         <View style={styles.body}>
            {storyTags.map((tag, i) => (
               <StoryTagRow key={tag.id} tag={tag} index={i} />
            ))}
         </View>
      </CardFace>
   );
}

export function StoryThemeCard({ theme }: { theme: StoryThemeTracker }) {
   return (
      <CardFace title="Story Theme" header={STORY_THEME.header} headerFg={STORY_THEME.headerFg} accent={STORY_THEME.accent}>
         <Text style={styles.legend}>
            Power {'•'} <Text style={styles.legendWeak}>Weakness</Text>
         </Text>
         <View style={[styles.mainTagBand, { borderColor: mix(STORY_THEME.accent, PAPER, 0.4) }]}>
            <Text
               style={[
                  styles.mainTag,
                  theme.mainTag.isScratched ? styles.mainTagScratched : theme.mainTag.isActive ? styles.mainTagActive : {},
               ]}
            >
               {theme.mainTag.name}
            </Text>
         </View>
         <View style={styles.body}>
            {theme.powerTags.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} />
            ))}
            {theme.weaknessTags.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} weakness />
            ))}
         </View>
      </CardFace>
   );
}
