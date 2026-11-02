// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it } from 'vitest';

// -- Local Imports --
import { elementWindowClassFor, findElementWindowKey, isElementWindowTarget } from './elementWindowDom';

afterEach(() => {
   document.body.innerHTML = '';
});

function mountWindow(key: string): HTMLElement {
   const root = document.createElement('div');
   root.className = elementWindowClassFor(key);
   root.innerHTML = '<div class="body"><button class="inner">x</button></div>';
   document.body.appendChild(root);
   return root;
}

describe('isElementWindowTarget', () => {
   it('is true for the root and any node inside it', () => {
      const root = mountWindow('drawerItem:a');
      expect(isElementWindowTarget(root)).toBe(true);
      expect(isElementWindowTarget(root.querySelector('.inner'))).toBe(true);
      expect(isElementWindowTarget(root.querySelector('.inner')!.firstChild)).toBe(true);
   });

   it('is false outside every window, including a portal sibling', () => {
      mountWindow('drawerItem:a');
      const popover = document.createElement('div');
      document.body.appendChild(popover);
      expect(isElementWindowTarget(popover)).toBe(false);
      expect(isElementWindowTarget(document.body)).toBe(false);
      expect(isElementWindowTarget(null)).toBe(false);
   });
});

describe('findElementWindowKey', () => {
   it('round-trips keys with separators and unusual characters', () => {
      for (const key of ['drawerItem:abc-123', 'characterTracker:c1:storyTags:t_1', 'boardItem:b/1:i 2']) {
         const root = mountWindow(key);
         expect(findElementWindowKey(root.querySelector('.inner'))).toBe(key);
         root.remove();
      }
   });

   it('returns the nearest window key and null outside', () => {
      const a = mountWindow('drawerItem:a');
      mountWindow('drawerItem:b');
      expect(findElementWindowKey(a.querySelector('.inner'))).toBe('drawerItem:a');
      expect(findElementWindowKey(document.body)).toBeNull();
   });

   it('produces a class token with no whitespace beyond the marker split', () => {
      const classes = elementWindowClassFor('boardItem:b/1:i 2').split(' ');
      expect(classes).toHaveLength(2);
   });
});
