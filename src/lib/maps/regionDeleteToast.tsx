// -- Library Imports --
import toast from 'react-hot-toast';

// -- i18n Imports --
import i18n from 'i18next';

/*
 * The undo safety net for a region delete: a region cascade wipes its whole nested subtree (child POIs,
 * sub-regions, sub-maps) from three call sites with no confirmation, so every delete raises a non-blocking
 * toast naming what went and its nested size, with an Undo that runs the standard map undo (the delete is
 * snapshot-based + id-stable, so it restores the subtree verbatim). Imperative, so it reads the global i18n
 * instance; the toast rides the app's themed Toaster surface.
 */

/** Raises the region-delete toast: names the region (untitled fallback), reports the nested count, wires Undo. */
export function notifyRegionDeleted(rawName: string, nestedCount: number, onUndo: () => void): void {
   const name = rawName.trim() || i18n.t('MapView.region.untitled');
   const message = nestedCount > 0
      ? i18n.t('Notifications.map.regionDeletedNested', { name, count: nestedCount })
      : i18n.t('Notifications.map.regionDeleted', { name });
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{message}</span>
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
