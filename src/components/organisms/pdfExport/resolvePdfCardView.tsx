// Resolves a card's type and game to its PDF print-view, mirroring resolveCardComponent. This registry is the
// single home for the PdfCardView objects: each builds its open-card faces from the components in the view
// files. It covers the LEGENDS, City of Mist, and Otherscape card types plus the game-agnostic portrait; any
// other (type, game) falls back to a styled placeholder so a mixed character never crashes. Each view's faces
// carry their own SurfaceProvider, so City-light and the dark Otherscape cards print on the right paper.

import { LegendsThemeFront, LegendsThemeBack } from './LegendsThemeView';
import { LegendsFellowshipFront, LegendsFellowshipBack } from './LegendsFellowshipView';
import { HeroFront, HeroBack } from './LegendsHeroView';
import { CityThemeFront, CityThemeBack, CityCrewFront, CityCrewBack } from './CityThemeView';
import { RiftFront, RiftBack } from './CityRiftView';
import { OtherscapeThemeFront, OtherscapeThemeBack, OtherscapeCrewFront, OtherscapeCrewBack } from './OtherscapeThemeView';
import { LoadoutFront, LoadoutBack } from './OtherscapeLoadoutView';
import { MercFront, MercBack } from './OtherscapeCharacterView';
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

export const cityThemeView: PdfCardView = {
   id: 'city-theme',
   buildFaces: (card) => [
      { w: FACE_W, node: <CityThemeFront card={card} /> },
      { w: FACE_W, node: <CityThemeBack card={card} /> },
   ],
};

export const cityCrewView: PdfCardView = {
   id: 'city-crew',
   buildFaces: (card) => [
      { w: FACE_W, node: <CityCrewFront card={card} /> },
      { w: FACE_W, node: <CityCrewBack card={card} /> },
   ],
};

export const cityRiftView: PdfCardView = {
   id: 'city-rift',
   buildFaces: (card) => [
      { w: FACE_W, node: <RiftFront card={card} /> },
      { w: FACE_W, node: <RiftBack card={card} /> },
   ],
};

export const otherscapeThemeView: PdfCardView = {
   id: 'otherscape-theme',
   buildFaces: (card) => [
      { w: FACE_W, node: <OtherscapeThemeFront card={card} /> },
      { w: FACE_W, node: <OtherscapeThemeBack card={card} /> },
   ],
};

export const otherscapeCrewView: PdfCardView = {
   id: 'otherscape-crew',
   buildFaces: (card) => [
      { w: FACE_W, node: <OtherscapeCrewFront card={card} /> },
      { w: FACE_W, node: <OtherscapeCrewBack card={card} /> },
   ],
};

export const otherscapeLoadoutView: PdfCardView = {
   id: 'otherscape-loadout',
   buildFaces: (card) => [
      { w: FACE_W, node: <LoadoutFront card={card} /> },
      { w: FACE_W, node: <LoadoutBack card={card} /> },
   ],
};

export const otherscapeCharacterView: PdfCardView = {
   id: 'otherscape-character',
   buildFaces: (card) => [
      { w: FACE_W, node: <MercFront card={card} /> },
      { w: FACE_W, node: <MercBack card={card} /> },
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

   if (game === 'CITY_OF_MIST') {
      if (cardType === 'CHARACTER_THEME') return cityThemeView;
      if (cardType === 'GROUP_THEME') return cityCrewView;
      if (cardType === 'CHARACTER_CARD') return cityRiftView;
   }

   if (game === 'OTHERSCAPE') {
      if (cardType === 'CHARACTER_THEME') return otherscapeThemeView;
      if (cardType === 'GROUP_THEME') return otherscapeCrewView;
      if (cardType === 'LOADOUT_THEME') return otherscapeLoadoutView;
      if (cardType === 'CHARACTER_CARD') return otherscapeCharacterView;
   }

   return placeholderCardView;
}
