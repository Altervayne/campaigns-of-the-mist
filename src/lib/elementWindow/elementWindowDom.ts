/*
 * DOM identity of element windows: the window's key rides in a data attribute on its root. Hosts and key
 * handlers use DOM containment of an event target instead of React-tree bubbling, because dialogs and popovers
 * opened from a window portal out of its DOM subtree.
 */

const KEY_ATTRIBUTE = 'data-element-window';

/** Root attributes that mark a window as the element window `key`. */
export function elementWindowRootProps(key: string): { [KEY_ATTRIBUTE]: string } {
   return { [KEY_ATTRIBUTE]: key };
}

function windowRootOf(target: EventTarget | null): Element | null {
   if (!(target instanceof Node)) return null;
   const element = target instanceof Element ? target : target.parentElement;
   return element?.closest(`[${KEY_ATTRIBUTE}]`) ?? null;
}

/** Screen top-left of every element window currently mounted. */
export function openElementWindowOrigins(): Array<{ x: number; y: number }> {
   return Array.from(document.querySelectorAll(`[${KEY_ATTRIBUTE}]`), (root) => {
      const rect = root.getBoundingClientRect();
      return { x: rect.left, y: rect.top };
   });
}

/** Screen rect of the window `key`, or null when it is not mounted. */
export function elementWindowRect(key: string): { x: number; y: number; width: number; height: number } | null {
   const root = Array.from(document.querySelectorAll(`[${KEY_ATTRIBUTE}]`)).find((element) => element.getAttribute(KEY_ATTRIBUTE) === key);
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
   return windowRootOf(target)?.getAttribute(KEY_ATTRIBUTE) ?? null;
}
