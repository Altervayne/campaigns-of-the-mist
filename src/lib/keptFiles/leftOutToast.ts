// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Type Imports --
import type { TFunction } from 'i18next';

/** How many of the items left out are named. */
const NAMED_ITEMS = 3;
/** Longer than a plain success, which has no names to read. */
const DURATION_MS = 10_000;

/**
 * The success toast of a file written or read. What it does not contain follows the message: the first names,
 * then how many more.
 */
export function toastWithLeftOut(message: string, leftOut: readonly string[], t: TFunction): void {
   if (leftOut.length === 0) {
      toast.success(message);
      return;
   }
   const names = leftOut.slice(0, NAMED_ITEMS).map((name) => name.trim() || t('Tabs.untitled')).join(', ');
   const more = leftOut.length - NAMED_ITEMS;
   const list = more > 0 ? t('Notifications.drawer.leftOutMore', { names, count: more }) : names;
   toast.success(`${message} ${t('Notifications.drawer.leftOut', { names: list })}`, { duration: DURATION_MS });
}
