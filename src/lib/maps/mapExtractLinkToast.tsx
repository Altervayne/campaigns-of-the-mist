// -- Library Imports --
import toast from 'react-hot-toast';

// -- Icon Imports --
import { X } from 'lucide-react';

// -- i18n Imports --
import i18n from 'i18next';

/*
 * The feedback for the two region topology ops. Extract and a destructive re-link cross the drawer and re-parent
 * or reap subtrees, so they surface a non-blocking toast with Undo (the op hands back the reversal), mirroring
 * the region-delete toast. Extract also offers Open, jumping to the new standalone map's tab WITHOUT dismissing
 * (so Undo stays reachable after going to look at the result). The toasts persist until acted on or dismissed so
 * a look-then-undo trip can't lose them. Imperative, so they read the global i18n instance and ride the app's
 * themed Toaster surface.
 */

/** Persist until the user acts (Undo/Open) or dismisses; the default auto-timeout would lose a look-then-undo. */
const PERSIST = { duration: Infinity } as const;

const ACTION_BUTTON =
   'shrink-0 rounded-md border border-border px-2 py-0.5 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const CLOSE_BUTTON =
   'shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** The dismiss control for a persistent toast (no auto-timeout, so a manual close is the only way out besides acting). */
const closeButton = (id: string) => (
   <button type="button" onClick={() => toast.dismiss(id)} aria-label={i18n.t('Common.close')} className={CLOSE_BUTTON}>
      <X className="h-4 w-4" />
   </button>
);

/** Names the extracted map, wiring Open (jump to its tab, keeping the toast) and Undo (reverse the promotion). */
export function notifyRegionExtracted(rawName: string, onOpen: () => void, onUndo: () => void): void {
   const name = rawName.trim() || i18n.t('MapView.region.untitled');
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{i18n.t('Notifications.map.regionExtracted', { name })}</span>
         <button type="button" onClick={onOpen} className={ACTION_BUTTON}>
            {i18n.t('MapView.subArea.open')}
         </button>
         <button type="button" onClick={() => { onUndo(); toast.dismiss(instance.id); }} className={ACTION_BUTTON}>
            {i18n.t('Actions.undo')}
         </button>
         {closeButton(instance.id)}
      </span>
   ), PERSIST);
}

/** Names the linked map, wiring Undo. A destructive re-link (a reaped owned child) leads with the reap wording. */
export function notifyRegionLinked(rawName: string, reapedContent: boolean, onUndo: () => void): void {
   const name = rawName.trim() || i18n.t('MapView.region.untitled');
   const message = reapedContent
      ? i18n.t('Notifications.map.regionLinkReplaced')
      : i18n.t('Notifications.map.regionLinked', { name });
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{message}</span>
         <button type="button" onClick={() => { onUndo(); toast.dismiss(instance.id); }} className={ACTION_BUTTON}>
            {i18n.t('Actions.undo')}
         </button>
         {closeButton(instance.id)}
      </span>
   ), PERSIST);
}
