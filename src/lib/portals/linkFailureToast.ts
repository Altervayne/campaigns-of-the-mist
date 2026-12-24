// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Type Imports --
import type { UnavailableReason } from '@/lib/drawer/unavailableReason';

/** What following a link says when nothing opens: why this build cannot, else that the target is gone. */
export function toastLinkFailure(t: (key: string) => string, reason?: UnavailableReason): void {
   if (reason) toast(t(`Unavailable.${reason}`));
   else toast.error(t('Notifications.link.targetNotFound'));
}
