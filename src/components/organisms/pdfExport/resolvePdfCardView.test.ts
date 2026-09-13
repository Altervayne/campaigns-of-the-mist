import { describe, it, expect } from 'vitest';
import {
   resolvePdfCardView,
   legendsThemeView,
   legendsFellowshipView,
   legendsHeroView,
   cityThemeView,
   cityCrewView,
   cityRiftView,
   otherscapeThemeView,
   otherscapeCrewView,
   otherscapeLoadoutView,
   otherscapeCharacterView,
   portraitView,
   placeholderCardView,
} from './resolvePdfCardView';

describe('resolvePdfCardView', () => {
   it('maps the LEGENDS card types to their real views', () => {
      expect(resolvePdfCardView('CHARACTER_THEME', 'LEGENDS')).toBe(legendsThemeView);
      expect(resolvePdfCardView('GROUP_THEME', 'LEGENDS')).toBe(legendsFellowshipView);
      expect(resolvePdfCardView('CHARACTER_CARD', 'LEGENDS')).toBe(legendsHeroView);
   });

   it('maps the CITY_OF_MIST card types to their real views', () => {
      expect(resolvePdfCardView('CHARACTER_THEME', 'CITY_OF_MIST')).toBe(cityThemeView);
      expect(resolvePdfCardView('GROUP_THEME', 'CITY_OF_MIST')).toBe(cityCrewView);
      expect(resolvePdfCardView('CHARACTER_CARD', 'CITY_OF_MIST')).toBe(cityRiftView);
   });

   it('maps the OTHERSCAPE card types to their real views', () => {
      expect(resolvePdfCardView('CHARACTER_THEME', 'OTHERSCAPE')).toBe(otherscapeThemeView);
      expect(resolvePdfCardView('GROUP_THEME', 'OTHERSCAPE')).toBe(otherscapeCrewView);
      expect(resolvePdfCardView('LOADOUT_THEME', 'OTHERSCAPE')).toBe(otherscapeLoadoutView);
      expect(resolvePdfCardView('CHARACTER_CARD', 'OTHERSCAPE')).toBe(otherscapeCharacterView);
   });

   it('maps the portrait for every game (game-agnostic)', () => {
      expect(resolvePdfCardView('IMAGE_CARD', 'LEGENDS')).toBe(portraitView);
      expect(resolvePdfCardView('IMAGE_CARD', 'CITY_OF_MIST')).toBe(portraitView);
      expect(resolvePdfCardView('IMAGE_CARD', 'OTHERSCAPE')).toBe(portraitView);
   });

   it('falls back to the placeholder for not-yet-implemented (type, game) pairs', () => {
      // Challenge cards have no PDF view yet in any game.
      expect(resolvePdfCardView('CHALLENGE_CARD', 'LEGENDS')).toBe(placeholderCardView);
      expect(resolvePdfCardView('CHALLENGE_CARD', 'CITY_OF_MIST')).toBe(placeholderCardView);
      expect(resolvePdfCardView('CHALLENGE_CARD', 'OTHERSCAPE')).toBe(placeholderCardView);
      // A loadout theme is unreachable outside Otherscape.
      expect(resolvePdfCardView('LOADOUT_THEME', 'LEGENDS')).toBe(placeholderCardView);
   });
});
