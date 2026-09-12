// Resolves a card's type and game to its PDF print-view, mirroring resolveCardComponent. This registry is the
// single home for the PdfCardView objects: each builds its open-card faces from the components in the view
// files. Slice 1 covers the LEGENDS card types and the game-agnostic portrait; any other (type, game) falls
// back to a styled placeholder so a mixed character never crashes. City of Mist and Otherscape views replace
// those placeholders in slices 2/3.

import { LegendsThemeFront, LegendsThemeBack } from './LegendsThemeView';
import { LegendsFellowshipFront, LegendsFellowshipBack } from './LegendsFellowshipView';
import { HeroFront, HeroBack } from './LegendsHeroView';
import { PortraitCard } from './PortraitView';
import { PlaceholderCard } from './PlaceholderCardView';
import { FACE_W, FACE_H, DEFAULT_PORTRAIT_RATIO } from './pdfStyles';
import type { PdfCardView } from './pdfCardView';
import type { ImageCardDetails } from '@/lib/types/character';
import type { GameSystem, GeneralItemType } from '@/lib/types/drawer';

export const legendsThemeView: PdfCardView = {
   id: 'legends-theme',
   buildFaces: (card) => [
      { w: FACE_W, node: <LegendsThemeFront card={card} /> },
      { w: FACE_W, node: <LegendsThemeBack card={card} /> },
   ],
};

export const legendsFellowshipView: PdfCardView = {
   id: 'legends-fellowship',
   buildFaces: (card) => [
      { w: FACE_W, node: <LegendsFellowshipFront card={card} /> },
      { w: FACE_W, node: <LegendsFellowshipBack card={card} /> },
   ],
};

export const legendsHeroView: PdfCardView = {
   id: 'legends-hero',
   buildFaces: (card) => [
      { w: FACE_W, node: <HeroFront card={card} /> },
      { w: FACE_W, node: <HeroBack card={card} /> },
   ],
};

export const portraitView: PdfCardView = {
   id: 'portrait',
   // The image's own aspect ratio sets the face width against the shared face height.
   buildFaces: (card, ctx) => {
      const details = card.details as ImageCardDetails;
      const ratio = details.width && details.height ? details.width / details.height : DEFAULT_PORTRAIT_RATIO;
      return [{ w: FACE_H * ratio, node: <PortraitCard dataUri={ctx.portraitUri} /> }];
   },
};

export const placeholderCardView: PdfCardView = {
   id: 'placeholder',
   buildFaces: (card) => [{ w: FACE_W, node: <PlaceholderCard title={card.title} /> }],
};

export function resolvePdfCardView(cardType: GeneralItemType, game: GameSystem): PdfCardView {
   // Portraits are game-agnostic: one view for every game.
   if (cardType === 'IMAGE_CARD') return portraitView;

   if (game === 'LEGENDS') {
      if (cardType === 'CHARACTER_THEME') return legendsThemeView;
      if (cardType === 'GROUP_THEME') return legendsFellowshipView;
      if (cardType === 'CHARACTER_CARD') return legendsHeroView;
   }

   return placeholderCardView;
}
