// -- Local Imports --
import { resolveLocaleCode } from './locales';

/**
 * The locale dates are written in: the app's language, in the browser's regional form of it when there is
 * one, so an English app on a British browser keeps British dates.
 */
export function resolveDateLocale(language: string | undefined, browserLanguages: readonly string[] = navigator.languages ?? []): string {
   const code = resolveLocaleCode(language);
   return browserLanguages.find((tag) => tag.split('-')[0] === code) ?? code;
}
