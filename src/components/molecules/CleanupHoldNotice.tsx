// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Type Imports --
import type { CleanupHold } from '@/lib/storedContent/cleanupHold';

interface CleanupHoldNoticeProps {
   /** What keeps the cleanup of stored files paused; `null` renders nothing. */
   hold: CleanupHold | null;
}

/** Says that no stored file is being cleaned up, and which items are the reason. */
export function CleanupHoldNotice({ hold }: CleanupHoldNoticeProps) {
   const { t } = useTranslation();

   if (!hold) return null;

   const names = hold.names.join(', ');

   return (
      <div className="text-xs text-muted-foreground wrap-anywhere">
         <p>{t('SettingsDialog.storage.held', { count: hold.count })}</p>
         {names && <p>{hold.others > 0 ? t('SettingsDialog.storage.heldMore', { names, count: hold.others }) : names}</p>}
      </div>
   );
}
