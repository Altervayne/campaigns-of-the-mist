// -- Library Imports --
import { describe, expect, it } from 'vitest';

// -- Module Imports --
import { drawerItemCapabilities, hasDrawerItemCapability, itemTypesWithCapability } from './drawerItemCapabilities';

// -- Type Imports --
import type { GeneralItemType } from '@/lib/types/drawer';

/*
 * The accessor contract only. Which surface offers which action, across every item type, is pinned where
 * it is user-visible (`MobileDrawerContextMenu.actions.test.tsx`).
 */

const ADD_TO_CHARACTER_TYPES: readonly GeneralItemType[] = [
   'CHARACTER_CARD',
   'CHARACTER_THEME',
   'GROUP_THEME',
   'LOADOUT_THEME',
   'IMAGE_CARD',
   'CHALLENGE_CARD',
   'STATUS_TRACKER',
   'STORY_TAG_TRACKER',
   'STORY_THEME_TRACKER',
];

const OPEN_IN_WINDOW_ONLY_TYPES: readonly GeneralItemType[] = ['JOURNAL', 'ROLL_TABLE'];

const NO_WINDOW_TYPES: readonly GeneralItemType[] = ['FULL_CHARACTER_SHEET', 'FULL_BOARD', 'NOTE', 'PDF', 'MAP', 'POST_IT'];

describe('drawerItemCapabilities', () => {
   it('declares ADD_TO_CHARACTER for the cards and trackers the sheet accepts', () => {
      for (const type of ADD_TO_CHARACTER_TYPES) {
         expect(drawerItemCapabilities(type)).toContain('ADD_TO_CHARACTER');
      }
   });

   it('declares OPEN_IN_WINDOW for every type an element window can host', () => {
      for (const type of [...ADD_TO_CHARACTER_TYPES, ...OPEN_IN_WINDOW_ONLY_TYPES]) {
         expect(hasDrawerItemCapability(type, 'OPEN_IN_WINDOW')).toBe(true);
      }
      for (const type of OPEN_IN_WINDOW_ONLY_TYPES) {
         expect(drawerItemCapabilities(type)).toEqual(['OPEN_IN_WINDOW']);
      }
   });

   it('declares OPEN_IN_WINDOW for none of the whole-aggregate types or post-its', () => {
      for (const type of NO_WINDOW_TYPES) {
         expect(hasDrawerItemCapability(type, 'OPEN_IN_WINDOW')).toBe(false);
      }
   });

   it('lists exactly the hostable types for OPEN_IN_WINDOW', () => {
      expect([...itemTypesWithCapability('OPEN_IN_WINDOW')].sort()).toEqual([...ADD_TO_CHARACTER_TYPES, ...OPEN_IN_WINDOW_ONLY_TYPES].sort());
      expect(itemTypesWithCapability('ADD_TO_CHARACTER')).toEqual(expect.arrayContaining([...ADD_TO_CHARACTER_TYPES]));
   });

   it('declares nothing for a listed-nowhere type, an unknown type, or an unresolved one', () => {
      expect(drawerItemCapabilities('NOTE')).toEqual([]);
      expect(drawerItemCapabilities('FUTURE_ITEM_TYPE' as GeneralItemType)).toEqual([]);
      expect(drawerItemCapabilities(undefined)).toEqual([]);
   });

   it('answers no for a capability an inherited object property could otherwise supply', () => {
      expect(hasDrawerItemCapability('constructor' as GeneralItemType, 'ADD_TO_CHARACTER')).toBe(false);
      expect(hasDrawerItemCapability('toString' as GeneralItemType, 'ADD_TO_CHARACTER')).toBe(false);
      expect(hasDrawerItemCapability('constructor' as GeneralItemType, 'OPEN_IN_WINDOW')).toBe(false);
   });
});
