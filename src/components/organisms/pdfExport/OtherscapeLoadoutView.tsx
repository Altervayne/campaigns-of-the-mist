// Otherscape loadout card (LOADOUT_THEME): front = wildcard-slots line, Loaded / Unloaded gear, and Flaws;
// back = Special Improvements. Gear rows never strike through (loaded vs unloaded is shown by section and by
// dimming the unloaded rows), unlike ordinary burnable tags. Prints on the loadout's dark green surface.

import { View, Text } from '@react-pdf/renderer';
import { CardFace, Pips, TagRow } from './PdfCardParts';
import { ImprovementsBody } from './LegendsThemeView';
import { useSurfaceStyles, usePrinterFriendly } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { OS_LOADOUT, toPrinterFriendly, type CardTypeStyle, type TypePalette } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, OtherscapeLoadoutDetails, Tag } from '@/lib/types/character';

/** The loadout color style; printer-friendly swaps only the paper/ink. */
function useLoadoutStyle(): CardTypeStyle {
   return usePrinterFriendly() ? toPrinterFriendly(OS_LOADOUT) : OS_LOADOUT;
}

/** A gear row: zebra-striped like a tag, but never struck; unloaded gear renders dimmed. */
function GearRow({ name, index, dimmed }: { name: string; index: number; dimmed?: boolean }) {
   const styles = useSurfaceStyles();
   const even = index % 2 === 0;
   return (
      <Text style={[styles.tagRow, even ? styles.tagRowEven : styles.tagRowOdd, dimmed ? styles.tagMuted : {}]}>
         {name}
      </Text>
   );
}

function GearSection({ title, gear, dimmed }: { title: string; gear: Tag[]; dimmed?: boolean }) {
   const styles = useSurfaceStyles();
   return (
      <>
         <Text style={styles.sectionBand}>{title}</Text>
         {gear.length > 0 ? (
            gear.map((t, i) => <GearRow key={t.id} name={t.name} index={i} dimmed={dimmed} />)
         ) : (
            <Text style={styles.emptyNote}>No Gear</Text>
         )}
      </>
   );
}

function LoadoutFrontBody({ details, palette }: { details: OtherscapeLoadoutDetails; palette: TypePalette }) {
   const styles = useSurfaceStyles();
   const loaded = details.powerTags.filter((t) => !t.isScratched);
   const unloaded = details.powerTags.filter((t) => t.isScratched);
   return (
      <CardFace title="Loadout Theme" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.legend}>
            Gear {'•'} <Text style={styles.legendWeak}>Flaw</Text>
         </Text>

         <View style={styles.wildcardRow}>
            <Text style={styles.wildcardLabel}>Wildcard Slots</Text>
            <Text style={styles.wildcardValue}>{details.wildcardSlots}</Text>
         </View>

         <View style={styles.body}>
            <GearSection title="Loaded Gear" gear={loaded} />
            <GearSection title="Unloaded Gear" gear={unloaded} dimmed />

            <Text style={styles.sectionBand}>Flaws</Text>
            {details.weaknessTags.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} weakness />
            ))}
         </View>

         <View style={styles.tracksRow}>
            <Pips label="Upgrade" count={details.attention} color={palette.accent} />
         </View>
      </CardFace>
   );
}

function LoadoutBackBody({ details, palette }: { details: OtherscapeLoadoutDetails; palette: TypePalette }) {
   return (
      <CardFace title="Loadout Theme" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <ImprovementsBody improvements={details.improvements} />
      </CardFace>
   );
}

export function LoadoutFront({ card }: { card: Card }) {
   const { surface, palette } = useLoadoutStyle();
   return (
      <SurfaceProvider surface={surface}>
         <LoadoutFrontBody details={card.details as OtherscapeLoadoutDetails} palette={palette} />
      </SurfaceProvider>
   );
}

export function LoadoutBack({ card }: { card: Card }) {
   const { surface, palette } = useLoadoutStyle();
   return (
      <SurfaceProvider surface={surface}>
         <LoadoutBackBody details={card.details as OtherscapeLoadoutDetails} palette={palette} />
      </SurfaceProvider>
   );
}
