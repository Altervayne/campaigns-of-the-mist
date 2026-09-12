import { describe, it, expect } from 'vitest';
import {
   resolvePdfCardView,
   legendsThemeView,
   legendsFellowshipView,
   legendsHeroView,
   portraitView,
   placeholderCardView,
} from './resolvePdfCardView';

describe('resolvePdfCardView', () => {
   it('maps the LEGENDS card types to their real views', () => {
      expect(resolvePdfCardView('CHARACTER_THEME', 'LEGENDS')).toBe(legendsThemeView);
      expect(resolvePdfCardView('GROUP_THEME', 'LEGENDS')).toBe(legendsFellowshipView);
      expect(resolvePdfCardView('CHARACTER_CARD', 'LEGENDS')).toBe(legendsHeroView);
   });

   it('maps the portrait for every game (game-agnostic)', () => {
      expect(resolvePdfCardView('IMAGE_CARD', 'LEGENDS')).toBe(portraitView);
      expect(resolvePdfCardView('IMAGE_CARD', 'CITY_OF_MIST')).toBe(portraitView);
      expect(resolvePdfCardView('IMAGE_CARD', 'OTHERSCAPE')).toBe(portraitView);
   });

   it('falls back to the placeholder for not-yet-implemented (type, game) pairs', () => {
      expect(resolvePdfCardView('CHARACTER_THEME', 'CITY_OF_MIST')).toBe(placeholderCardView);
      expect(resolvePdfCardView('CHARACTER_CARD', 'OTHERSCAPE')).toBe(placeholderCardView);
      expect(resolvePdfCardView('LOADOUT_THEME', 'OTHERSCAPE')).toBe(placeholderCardView);
   });
});
