// Otherscape merc card (CHARACTER_CARD): front = name, the Essence hexagon diagram, and crew relationships;
// back = Specials power tags. Prints on the merc card's light surface. The hexagon is a faithful port of the
// on-screen diagram (three colored theme sectors, concentric level hexagons, vertex labels, and the essence
// position dot computed from the theme counts); colors resolve to hex since react-pdf has no CSS variables.

import { View, Text, Svg, Polygon, Line, Circle } from '@react-pdf/renderer';
import { CardFace, TagRow } from './PdfCardParts';
import { useSurfaceStyles, usePrinterFriendly } from './surfaceStyles';
import { SurfaceProvider } from './SurfaceProvider';
import { FACE_W, SANS } from './pdfStyles';
import { OS_CHARACTER, toPrinterFriendly, hslToHex, type CardTypeStyle, type TypePalette } from '@/lib/pdfExport/pdfExportPalettes';
import type { Card, OtherscapeCharacterDetails } from '@/lib/types/character';

/** The merc color style; printer-friendly swaps only the body paper/ink (the hexagon keeps its own colors). */
function useMercStyle(): CardTypeStyle {
   return usePrinterFriendly() ? toPrinterFriendly(OS_CHARACTER) : OS_CHARACTER;
}

// Hexagon fits the face width at the viewBox aspect ratio (220 x 180).
const SVG_W = FACE_W - 16;
const SVG_H = (SVG_W * 180) / 220;

// Sector fills + theme-name colors + position dot, lifted from the on-screen diagram.
const SELF = hslToHex(338, 100, 55);
const MYTHOS = hslToHex(268, 100, 64);
const NOISE = hslToHex(187, 79, 46);
const SELF_LABEL = hslToHex(338, 100, 30);
const MYTHOS_LABEL = hslToHex(268, 100, 35);
const NOISE_LABEL = hslToHex(187, 79, 25);
const DOT_FILL = hslToHex(0, 0, 20);
const DOT_STROKE = hslToHex(0, 0, 100);

// The hexagon keeps its own colors in both modes; sourced from the merc card's own style, not the print surface.
const ACCENT = OS_CHARACTER.palette.accent; // hexagon lines + center
const LABEL = OS_CHARACTER.surface.ink; // vertex labels

type Essence = OtherscapeCharacterDetails['essence'];

/** The essence vertex name for the theme counts, or '' when no themes (matches the on-screen pill). */
function essenceName({ self, mythos, noise }: Essence): string {
   const hasSelf = self > 0;
   const hasMythos = mythos > 0;
   const hasNoise = noise > 0;
   if (hasSelf && hasMythos && hasNoise) return 'Nexus';
   if (hasSelf && !hasMythos && !hasNoise) return 'Real';
   if (!hasSelf && hasMythos && !hasNoise) return 'Avatar / Conduit';
   if (!hasSelf && !hasMythos && hasNoise) return 'Singularity';
   if (hasSelf && hasMythos && !hasNoise) return 'Spiritualist';
   if (hasMythos && hasNoise && !hasSelf) return 'Transhuman';
   if (hasNoise && hasSelf && !hasMythos) return 'Cyborg';
   return '';
}

/** The essence position dot coordinates, or null when no themes (the dot is then hidden). */
function essenceDot({ self, mythos, noise }: Essence): { x: number; y: number } | null {
   if (self === 0 && mythos === 0 && noise === 0) return null;
   const hasSelf = self > 0;
   const hasMythos = mythos > 0;
   const hasNoise = noise > 0;
   const cx = 100;
   const cy = 100;
   const d = 35;
   if (hasSelf && hasMythos && hasNoise) return { x: cx, y: cy };
   if (hasSelf && !hasMythos && !hasNoise) return { x: cx, y: cy - d };
   if (!hasSelf && hasMythos && !hasNoise) {
      const a = Math.atan2(35, 60);
      return { x: cx + d * Math.cos(a), y: cy + d * Math.sin(a) };
   }
   if (!hasSelf && !hasMythos && hasNoise) {
      const a = Math.atan2(35, -60);
      return { x: cx + d * Math.cos(a), y: cy + d * Math.sin(a) };
   }
   if (hasSelf && hasMythos && !hasNoise) {
      const a = Math.atan2(-35, 60);
      return { x: cx + d * Math.cos(a), y: cy + d * Math.sin(a) };
   }
   if (hasMythos && hasNoise && !hasSelf) return { x: cx, y: cy + d };
   if (hasNoise && hasSelf && !hasMythos) {
      const a = Math.atan2(-35, -60);
      return { x: cx + d * Math.cos(a), y: cy + d * Math.sin(a) };
   }
   return null;
}

function EssenceDiagram({ essence }: { essence: Essence }) {
   const dot = essenceDot(essence);
   return (
      <Svg viewBox="-10 10 220 180" width={SVG_W} height={SVG_H}>
         <Circle cx="100" cy="100" r="1.5" fill={ACCENT} />

         {/* Self sector (top), outer-to-inner opacity layers */}
         <Polygon points="100,30 160,65 100,100 40,65" fill={SELF} fillOpacity={0.04} />
         <Polygon points="100,47.5 145,73.75 100,100 55,73.75" fill={SELF} fillOpacity={0.06} />
         <Polygon points="100,65 130,82.5 100,100 70,82.5" fill={SELF} fillOpacity={0.08} />
         <Polygon points="100,82.5 115,91.25 100,100 85,91.25" fill={SELF} fillOpacity={0.12} />

         {/* Mythos sector (bottom-right) */}
         <Polygon points="160,65 160,135 100,170 100,100" fill={MYTHOS} fillOpacity={0.04} />
         <Polygon points="145,73.75 145,126.25 100,152.5 100,100" fill={MYTHOS} fillOpacity={0.06} />
         <Polygon points="130,82.5 130,117.5 100,135 100,100" fill={MYTHOS} fillOpacity={0.08} />
         <Polygon points="115,91.25 115,108.75 100,117.5 100,100" fill={MYTHOS} fillOpacity={0.12} />

         {/* Noise sector (bottom-left) */}
         <Polygon points="40,65 40,135 100,170 100,100" fill={NOISE} fillOpacity={0.04} />
         <Polygon points="55,73.75 55,126.25 100,152.5 100,100" fill={NOISE} fillOpacity={0.06} />
         <Polygon points="70,82.5 70,117.5 100,135 100,100" fill={NOISE} fillOpacity={0.08} />
         <Polygon points="85,91.25 85,108.75 100,117.5 100,100" fill={NOISE} fillOpacity={0.12} />

         {/* Division lines from center to each vertex */}
         <Line x1="100" y1="100" x2="100" y2="30" stroke={ACCENT} strokeWidth={1} strokeOpacity={0.4} />
         <Line x1="100" y1="100" x2="160" y2="65" stroke={ACCENT} strokeWidth={1} strokeOpacity={0.4} />
         <Line x1="100" y1="100" x2="160" y2="135" stroke={ACCENT} strokeWidth={1} strokeOpacity={0.4} />
         <Line x1="100" y1="100" x2="100" y2="170" stroke={ACCENT} strokeWidth={1} strokeOpacity={0.4} />
         <Line x1="100" y1="100" x2="40" y2="135" stroke={ACCENT} strokeWidth={1} strokeOpacity={0.4} />
         <Line x1="100" y1="100" x2="40" y2="65" stroke={ACCENT} strokeWidth={1} strokeOpacity={0.4} />

         {/* Concentric level hexagons, inner to outer */}
         <Polygon points="100,82.5 115,91.25 115,108.75 100,117.5 85,108.75 85,91.25" fill={ACCENT} fillOpacity={0.03} stroke={ACCENT} strokeWidth={0.5} strokeOpacity={0.3} />
         <Polygon points="100,65 130,82.5 130,117.5 100,135 70,117.5 70,82.5" fill={ACCENT} fillOpacity={0.05} stroke={ACCENT} strokeWidth={0.75} strokeOpacity={0.4} />
         <Polygon points="100,47.5 145,73.75 145,126.25 100,152.5 55,126.25 55,73.75" fill={ACCENT} fillOpacity={0.07} stroke={ACCENT} strokeWidth={1} strokeOpacity={0.5} />
         <Polygon points="100,30 160,65 160,135 100,170 40,135 40,65" fill={ACCENT} fillOpacity={0.09} stroke={ACCENT} strokeWidth={2} />

         {/* Vertex labels */}
         <Text x="100" y="24" textAnchor="middle" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 9 }}>Real</Text>
         <Text x="152" y="55" textAnchor="start" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 8 }}>Spiritualist</Text>
         <Text x="152" y="151" textAnchor="start" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 8 }}>Avatar</Text>
         <Text x="152" y="161" textAnchor="start" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 8 }}>Conduit</Text>
         <Text x="100" y="181" textAnchor="middle" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 8 }}>Transhuman</Text>
         <Text x="48" y="151" textAnchor="end" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 8 }}>Singularity</Text>
         <Text x="48" y="55" textAnchor="end" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 8 }}>Cyborg</Text>
         <Text x="105" y="108" textAnchor="start" fill={LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 9 }}>Nexus</Text>

         {/* Theme-type labels inside their sectors */}
         <Text x="120" y="73" textAnchor="middle" fill={SELF_LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 11 }}>Self</Text>
         <Text x="127" y="137" textAnchor="middle" fill={MYTHOS_LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 11 }}>Mythos</Text>
         <Text x="65" y="105" textAnchor="middle" fill={NOISE_LABEL} style={{ fontFamily: SANS, fontWeight: 'bold', fontSize: 11 }}>Noise</Text>

         {/* Essence position dot (hidden when no themes) */}
         {dot && <Circle cx={dot.x} cy={dot.y} r="4" fill={DOT_FILL} stroke={DOT_STROKE} strokeWidth={2} />}
      </Svg>
   );
}

function CharacterFrontBody({ details, palette }: { details: OtherscapeCharacterDetails; palette: TypePalette }) {
   const styles = useSurfaceStyles();
   const name = essenceName(details.essence);
   return (
      <CardFace title="Merc Card" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.heroName}>{details.characterName}</Text>

         <Text style={styles.sectionBand}>Essence</Text>
         <View style={styles.essenceDiagram}>
            <EssenceDiagram essence={details.essence} />
            {name !== '' && <Text style={styles.essenceName}>{name}</Text>}
         </View>

         <Text style={styles.sectionBand}>Crew Relationships</Text>
         <View style={styles.fellowHeadRow}>
            <Text style={styles.fellowHeadCell}>Companion</Text>
            <Text style={styles.fellowHeadCell}>Relation</Text>
         </View>
         {details.crewRelationships.map((r) => (
            <View key={r.id} style={styles.fellowRow}>
               <Text style={styles.fellowCell}>{r.companionName}</Text>
               <Text style={styles.fellowCell}>{r.relationshipTag}</Text>
            </View>
         ))}
      </CardFace>
   );
}

function CharacterBackBody({ details, palette }: { details: OtherscapeCharacterDetails; palette: TypePalette }) {
   const styles = useSurfaceStyles();
   return (
      <CardFace title="Merc Card" header={palette.header} headerFg={palette.headerFg} accent={palette.accent}>
         <Text style={styles.sectionBand}>Specials</Text>
         <View style={styles.body}>
            {details.specials.map((t, i) => (
               <TagRow key={t.id} tag={t} index={i} />
            ))}
         </View>
      </CardFace>
   );
}

export function MercFront({ card }: { card: Card }) {
   const { surface, palette } = useMercStyle();
   return (
      <SurfaceProvider surface={surface}>
         <CharacterFrontBody details={card.details as OtherscapeCharacterDetails} palette={palette} />
      </SurfaceProvider>
   );
}

export function MercBack({ card }: { card: Card }) {
   const { surface, palette } = useMercStyle();
   return (
      <SurfaceProvider surface={surface}>
         <CharacterBackBody details={card.details as OtherscapeCharacterDetails} palette={palette} />
      </SurfaceProvider>
   );
}
