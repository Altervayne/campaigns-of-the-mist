// -- Library Imports --
import toast from 'react-hot-toast';

// -- i18n Imports --
import i18n from 'i18next';

/*
 * The feedback for the two region topology ops. Extract and a destructive re-link cross the drawer and re-parent
 * or reap subtrees, so they surface a non-blocking toast with Undo (the op hands back the reversal), mirroring
 * the region-delete toast. Extract also offers Open, jumping to the new standalone map's tab. Imperative, so it
 * reads the global i18n instance; the toasts ride the app's themed Toaster surface.
 */

const ACTION_BUTTON =
   'shrink-0 rounded-md border border-border px-2 py-0.5 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Names the extracted map, wiring Open (jump to its tab) and Undo (reverse the promotion). */
export function notifyRegionExtracted(rawName: string, onOpen: () => void, onUndo: () => void): void {
   const name = rawName.trim() || i18n.t('MapView.region.untitled');
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{i18n.t('Notifications.map.regionExtracted', { name })}</span>
         <button type="button" onClick={() => { onOpen(); toast.dismiss(instance.id); }} className={ACTION_BUTTON}>
            {i18n.t('MapView.subArea.open')}
         </button>
         <button type="button" onClick={() => { onUndo(); toast.dismiss(instance.id); }} className={ACTION_BUTTON}>
            {i18n.t('Actions.undo')}
         </button>
      </span>
   ));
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
      </span>
   ));
}
