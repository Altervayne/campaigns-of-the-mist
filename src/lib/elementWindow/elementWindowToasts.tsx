// -- Library Imports --
import toast from 'react-hot-toast';

// -- i18n Imports --
import i18n from 'i18next';

/*
 * Feedback for element windows closed without the user asking. Imperative, so it reads the global i18n
 * instance and rides the app's themed Toaster surface. The caller supplies the reopen action; this module
 * knows nothing about the store.
 */

/** Names the window closed to make room for a new one and offers to reopen it. */
export function notifyWindowCapClosed(closedLabel: string, openedLabel: string, onReopen: () => void): void {
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{i18n.t('ElementWindow.toast.capClosed', { closed: closedLabel, opened: openedLabel })}</span>
         <button
            type="button"
            onClick={() => { onReopen(); toast.dismiss(instance.id); }}
            className="shrink-0 rounded-md border border-border px-2 py-0.5 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
         >
            {i18n.t('ElementWindow.toast.reopen')}
         </button>
      </span>
   ));
}
