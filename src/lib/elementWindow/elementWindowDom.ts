/*
 * DOM identity of element windows. The window package accepts only a class and a style on its root, so the
 * window's key rides in a second class as a reversible, class-safe encoding. Hosts and key handlers use
 * DOM containment of an event target instead of React-tree bubbling, because dialogs and popovers opened from
 * a window portal out of its DOM subtree.
 */

/** Class on every element window root. */
export const ELEMENT_WINDOW_CLASS = 'cotm-element-window';

const KEY_CLASS_PREFIX = 'cotm-ew-';

/** Escapes every character outside [A-Za-z0-9-] as `_<hex>_`, so the result is a valid class token. */
function encodeKey(key: string): string {
   let out = '';
   for (const char of key) {
      out += /[A-Za-z0-9-]/.test(char) ? char : `_${char.codePointAt(0)!.toString(16)}_`;
   }
   return out;
}

function decodeKey(encoded: string): string {
   return encoded.replace(/_([0-9a-f]+)_/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

/** The class string for a window root: the shared marker plus the key-bearing class. */
export function elementWindowClassFor(key: string): string {
   return `${ELEMENT_WINDOW_CLASS} ${KEY_CLASS_PREFIX}${encodeKey(key)}`;
}

function windowRootOf(target: EventTarget | null): Element | null {
   if (!(target instanceof Node)) return null;
   const element = target instanceof Element ? target : target.parentElement;
   return element?.closest(`.${ELEMENT_WINDOW_CLASS}`) ?? null;
}

/** Screen top-left of every element window currently mounted. */
export function openElementWindowOrigins(): Array<{ x: number; y: number }> {
   return Array.from(document.querySelectorAll(`.${ELEMENT_WINDOW_CLASS}`), (root) => {
      const rect = root.getBoundingClientRect();
      return { x: rect.left, y: rect.top };
   });
}

/** Screen rect of the window `key`, or null when it is not mounted. */
export function elementWindowRect(key: string): { x: number; y: number; width: number; height: number } | null {
   const root = document.querySelector(`.${KEY_CLASS_PREFIX}${encodeKey(key)}`);
   if (!root) return null;
   const rect = root.getBoundingClientRect();
   return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
}

/** Whether the event target sits inside an element window's DOM. */
export function isElementWindowTarget(target: EventTarget | null): boolean {
   return windowRootOf(target) !== null;
}

/** The key of the window containing the target, or null when the target is outside every window. */
export function findElementWindowKey(target: EventTarget | null): string | null {
   const root = windowRootOf(target);
   if (!root) return null;
   for (const name of Array.from(root.classList)) {
      if (name.startsWith(KEY_CLASS_PREFIX)) return decodeKey(name.slice(KEY_CLASS_PREFIX.length));
   }
   return null;
}
