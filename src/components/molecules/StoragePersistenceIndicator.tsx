// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ShieldCheck, ShieldAlert } from 'lucide-react';

interface StoragePersistenceIndicatorProps {
   /** Grant state from the storage API; `null` (API unavailable) renders nothing. */
   persisted: boolean | null;
   className?: string;
}

/** Subtle readout of whether stored data is in the persistent box (safe) or best-effort (evictable). */
export function StoragePersistenceIndicator({ persisted, className }: StoragePersistenceIndicatorProps) {
   const { t } = useTranslation();

   if (persisted === null) return null;

   const Icon = persisted ? ShieldCheck : ShieldAlert;
   const label = persisted ? t('SettingsDialog.storage.persistent') : t('SettingsDialog.storage.bestEffort');
   const hint = persisted ? t('SettingsDialog.storage.persistentHint') : t('SettingsDialog.storage.bestEffortHint');

   return (
      <span
         title={hint}
         className={`inline-flex items-center gap-1 text-xs text-muted-foreground ${className ?? ''}`}
      >
         <Icon className="h-3.5 w-3.5 shrink-0" />
         <span className="truncate">{label}</span>
      </span>
   );
}
