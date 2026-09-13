// City of Mist rift card (CHARACTER_CARD): front = name, Mythos / Logos lines, a Name/Help/Hurt crew table,
// and a Build-Up track; back = Nemesis power tags. Prints on the rift's own light purple surface.

import { View, Text } from '@react-pdf/renderer';
import { CardFace, Pips, TagRow } from './PdfCardParts';
import { useSurfaceStyles } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { CITY_RIFT } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, CityRiftDetails } from '@/lib/types/character';

const { surface, palette } = CITY_RIFT;

function RiftFrontBody({ details }: { details: CityRiftDetails }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title="Rift Card" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.heroName}>{details.characterName}</Text>

         <Text style={styles.sectionBand}>Mythos</Text>
         <Text style={styles.questText}>{details.mythos || 'No Mythos defined'}</Text>

         <Text style={styles.sectionBand}>Logos</Text>
         <Text style={styles.questText}>{details.logos || 'No Logos defined'}</Text>

         <Text style={styles.sectionBand}>Crew</Text>
         <View style={styles.fellowHeadRow}>
            <Text style={styles.fellowHeadCell}>Name</Text>
            <Text style={styles.fellowHeadCell}>Help</Text>
            <Text style={styles.fellowHeadCell}>Hurt</Text>
         </View>
         {details.crewMembers.map((member) => (
            <View key={member.id} style={styles.fellowRow}>
               <Text style={styles.fellowCell}>{member.name}</Text>
               <Text style={styles.fellowCell}>{member.help}</Text>
               <Text style={styles.fellowCell}>{member.hurt}</Text>
            </View>
         ))}

         <View style={styles.heroSpacer} />

         <View style={styles.tracksRow}>
            <Pips label="Build-Up" count={details.buildup} max={5} color={palette.accent} />
         </View>
      </CardFace>
   );
}

function RiftBackBody({ details }: { details: CityRiftDetails }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title="Rift Card" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.sectionBand}>Nemesis</Text>
         <View style={styles.body}>
            {details.nemeses.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} />
            ))}
         </View>
      </CardFace>
   );
}

export function RiftFront({ card }: { card: Card }) {
   return (
      <SurfaceProvider surface={surface}>
         <RiftFrontBody details={card.details as CityRiftDetails} />
      </SurfaceProvider>
   );
}

export function RiftBack({ card }: { card: Card }) {
   return (
      <SurfaceProvider surface={surface}>
         <RiftBackBody details={card.details as CityRiftDetails} />
      </SurfaceProvider>
   );
}
