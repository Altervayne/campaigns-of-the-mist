// -- Library Imports --
import toast from 'react-hot-toast';

// -- i18n Imports --
import i18n from 'i18next';

/*
 * The undo safety net for an update-from-file, which replaces a whole map tree in place - a destructive write
 * a map cannot otherwise undo (it has no drawer copy). The caller retains the pre-update subtree and passes an
 * Undo that restores it, so the confirm-and-restore lives in one non-blocking toast (mirrors the region-delete
 * toast). Imperative, so it reads the global i18n instance; the toast rides the app's themed Toaster surface.
 */

/** Raises the map-updated toast: confirms the replace and wires an Undo that restores the retained subtree. */
export function notifyMapUpdated(onUndo: () => void): void {
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{i18n.t('Notifications.map.updatedFromFile')}</span>
         <button
            type="button"
            onClick={() => { onUndo(); toast.dismiss(instance.id); }}
            className="shrink-0 rounded-sm border border-border px-2 py-0.5 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
         >
            {i18n.t('Actions.undo')}
         </button>
      </span>
   ));
}
