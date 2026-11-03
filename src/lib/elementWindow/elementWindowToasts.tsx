// -- Library Imports --
import toast from 'react-hot-toast';

// -- i18n Imports --
import i18n from 'i18next';

/*
 * Feedback for element windows closed without the user asking. Imperative, so it reads the global i18n
 * instance and rides the app's themed Toaster surface. The caller supplies the reopen action and the owner's
 * name; this module knows nothing about the stores.
 */

/** The record a group of closed windows belonged to: a character sheet or a board, by display name. */
export interface WindowOwnerName {
   kind: 'sheet' | 'board';
   /** The live name; blank falls back to the untitled label. */
   name: string | undefined;
}

/** The owner as a sentence object ("Kael's sheet", "the board Docks"); the window's own owner row uses "Board: Docks". */
function ownerLabel({ kind, name }: WindowOwnerName): string {
   const shown = name && name.trim().length > 0 ? name : i18n.t(kind === 'sheet' ? 'Tabs.untitled' : 'Tabs.untitledBoard');
   return i18n.t(kind === 'sheet' ? 'ElementWindow.owner.sheet' : 'ElementWindow.toast.ownerBoard', { name: shown });
}

function toastWithReopen(message: string, onReopen: () => void): void {
   toast((instance) => (
      <span className="flex items-center gap-3">
         <span>{message}</span>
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

/** Names the window closed to make room for a new one and offers to reopen it. */
export function notifyWindowCapClosed(closedLabel: string, openedLabel: string, onReopen: () => void): void {
   toastWithReopen(i18n.t('ElementWindow.toast.capClosed', { closed: closedLabel, opened: openedLabel }), onReopen);
}

/**
 * Reports the windows closed along with their owner. With `onReopen` the toast offers to reopen them (the
 * owner stayed open); without it the toast is informational.
 */
export function notifyOwnerWindowsClosed(count: number, owner: WindowOwnerName, onReopen?: () => void): void {
   const message = i18n.t('ElementWindow.toast.ownerClosed', { count, owner: ownerLabel(owner) });
   if (onReopen) toastWithReopen(message, onReopen);
   else toast(message);
}
