// -- Library Imports --
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// -- Type Imports --
import type { i18n as I18nInstance } from 'i18next';

/*
 * The owner-closed toast reads as a sentence for both owner kinds, using the real English strings: a sheet is
 * "Kael's sheet" and a board is "the board Docks", singular and plural, with the untitled fallbacks.
 */

const mocks = vi.hoisted(() => ({ toast: vi.fn(), instance: null as null | I18nInstance }));

vi.mock('react-hot-toast', () => ({ default: Object.assign(mocks.toast, { dismiss: vi.fn() }) }));
vi.mock('i18next', () => ({
   default: { t: (...args: Parameters<I18nInstance['t']>) => mocks.instance!.t(...args) },
}));

import { notifyOwnerWindowsClosed } from './elementWindowToasts';
import en from '../../../messages/en.json';

beforeAll(async () => {
   const { default: i18next } = await vi.importActual<typeof import('i18next')>('i18next');
   mocks.instance = i18next.createInstance();
   await mocks.instance.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => mocks.toast.mockClear());

describe('notifyOwnerWindowsClosed', () => {
   it('names a sheet as a possessive', () => {
      notifyOwnerWindowsClosed(2, { kind: 'sheet', name: 'Kael' });
      expect(mocks.toast).toHaveBeenCalledWith("Closed 2 windows of Kael's sheet");
   });

   it('names a board as a noun phrase, not its window label', () => {
      notifyOwnerWindowsClosed(1, { kind: 'board', name: 'Docks' });
      expect(mocks.toast).toHaveBeenCalledWith('Closed 1 window of the board Docks');
   });

   it('falls back to the untitled board name', () => {
      notifyOwnerWindowsClosed(3, { kind: 'board', name: '  ' });
      expect(mocks.toast).toHaveBeenCalledWith(expect.stringMatching(/^Closed 3 windows of the board .+/));
   });
});
