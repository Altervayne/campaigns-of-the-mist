// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Local Imports --
import { resolveDateLocale } from './dateLocale';

describe('resolveDateLocale', () => {
   it('follows the app over the browser', () => {
      expect(resolveDateLocale('fr', ['en-US', 'en'])).toBe('fr');
   });

   it('keeps the regional form the browser asks for', () => {
      expect(resolveDateLocale('en', ['fr-FR', 'en-GB', 'en'])).toBe('en-GB');
      expect(resolveDateLocale('fr-FR', ['fr-CA'])).toBe('fr-CA');
   });

   it('falls back to English for a language the app does not have', () => {
      expect(resolveDateLocale('ja', ['ja-JP'])).toBe('en');
      expect(resolveDateLocale(undefined, [])).toBe('en');
   });
});
