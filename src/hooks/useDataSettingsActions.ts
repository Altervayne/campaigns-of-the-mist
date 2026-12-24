// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Store and Hook Imports --
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';
import { SWEEPS } from '@/features/sweeps';
import { estimateStorageUsage } from '@/lib/assets/assetGarbageCollector';
import { isStoragePersisted } from '@/lib/storage/persistentStorage';
import { readCleanupHold, type CleanupHold } from '@/lib/storedContent/cleanupHold';
import { clearWorkspace } from '@/lib/character/workspaceSession';
import { clearAllDrawerData } from '@/lib/drawer/drawerRepository';
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { getLegacyBlobRemovalState } from '@/lib/drawer/runDrawerMigration';
import { getCharacterLegacyBlobRemovalState } from '@/lib/character/runCharacterMigration';
import { useLegacyBlobRemovable } from '@/hooks/useLegacyBlobRemovable';
import { clearAllNonMetaTables, exportFullBackup, parseFullBackup, applyFullBackup, NewerBackupError, type FullBackupFile } from '@/lib/backup/fullBackup';
import { toastWithLeftOut } from '@/lib/keptFiles/leftOutToast';
import { readFileAsText } from '@/lib/utils/export-import';

/*
 * The shared Data & Storage logic behind both the desktop pane and the mobile Data screen: the destructive
 * reset/delete handlers, the migration + legacy-backup dialog wiring, and the storage usage + reclaim readout.
 * One home so the two surfaces can never drift on what "reset" or "delete drawer" actually clears.
 */
export function useDataSettingsActions() {
   const { t } = useTranslation();

   const [isResetAppDialogOpen, setIsResetAppDialogOpen] = useState(false);
   const [isDeleteDrawerDialogOpen, setIsDeleteDrawerDialogOpen] = useState(false);
   const [isRestoreBackupDialogOpen, setIsRestoreBackupDialogOpen] = useState(false);
   // The parsed, validated backup staged between the file pick and the hard confirm; applied on confirm.
   const [pendingBackup, setPendingBackup] = useState<FullBackupFile | null>(null);
   const [isMigrationDialogOpen, setIsMigrationDialogOpen] = useState(false);
   const [isLegacyBackupDialogOpen, setIsLegacyBackupDialogOpen] = useState(false);
   const [isLegacyCharacterBackupDialogOpen, setIsLegacyCharacterBackupDialogOpen] = useState(false);
   const { removable: legacyBlobRemovable, refresh: refreshLegacyBlobRemovable } = useLegacyBlobRemovable(getLegacyBlobRemovalState);
   const { removable: legacyCharacterRemovable, refresh: refreshLegacyCharacterRemovable } = useLegacyBlobRemovable(getCharacterLegacyBlobRemovalState);

   const handleAppReset = async () => {
      // Wipe every non-meta Dexie store in one pass (same set a restore replaces), then the in-memory
      // command history and the localStorage-backed workspace + app settings.
      await clearAllNonMetaTables();
      clearWorkspace();
      drawerCommandEngine.clear();
      useAppSettingsStore.persist.clearStorage();
      setTimeout(() => window.location.reload(), 500);
      toast.success(t('Notifications.general.appReset'));
   };

   const handleDeleteDrawer = async () => {
      await clearAllDrawerData();
      drawerCommandEngine.clear();
      setTimeout(() => window.location.reload(), 500);
      toast.success(t('Notifications.drawer.deleted'));
   };

   const handleExportBackup = async () => {
      try {
         const leftOut = await exportFullBackup();
         toastWithLeftOut(t('Notifications.backup.exported'), leftOut, t);
      } catch {
         toast.error(t('Notifications.backup.exportFailed'));
      }
   };

   // Restore is gated: parse + validate the picked file, then stage it behind the hard confirm below.
   const handleRestoreBackupFile = async (file: File) => {
      try {
         const backup = parseFullBackup(await readFileAsText(file));
         setPendingBackup(backup);
         setIsRestoreBackupDialogOpen(true);
      } catch (error) {
         toast.error(error instanceof NewerBackupError ? t('Notifications.backup.newerVersion') : t('Notifications.backup.invalidFile'));
      }
   };

   const handleConfirmRestore = async () => {
      if (!pendingBackup) return;
      setIsRestoreBackupDialogOpen(false);
      try {
         await applyFullBackup(pendingBackup);
         drawerCommandEngine.clear();
         setTimeout(() => window.location.reload(), 500);
      } catch {
         toast.error(t('Notifications.backup.restoreFailed'));
      }
   };

   // Storage usage + reclaim (asset GC). `null` means the estimate API is unavailable; the readout shows "unavailable".
   const [storageUsageBytes, setStorageUsageBytes] = useState<number | null>(null);
   const [isReclaiming, setIsReclaiming] = useState(false);
   // Whether stored data sits in the persistent box (evictable vs. safe); `null` when the API is unavailable.
   const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
   // What keeps the sweeps from deleting anything, as the latest one found it; `null` when nothing does.
   const [cleanupHold, setCleanupHold] = useState<CleanupHold | null>(null);

   // Refresh the usage + persistence + hold readout when the consuming screen mounts.
   useEffect(() => {
      let active = true;
      void estimateStorageUsage().then((usage) => {
         if (active) setStorageUsageBytes(usage);
      });
      void isStoragePersisted().then((persisted) => {
         if (active) setStoragePersisted(persisted);
      });
      void readCleanupHold().then((hold) => {
         if (active) setCleanupHold(hold);
      }).catch(() => {});
      return () => { active = false; };
   }, []);

   const formatMegabytes = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1);

   const handleReclaimImageSpace = async () => {
      setIsReclaiming(true);
      try {
         // Parallel sweeps, one combined readout.
         const results = await Promise.all(SWEEPS.map(({ run }) => run('manual')));
         // Trimming reads the storage left in use, so it waits for every sweep.
         for (const { evict } of SWEEPS) if (evict) results.push(await evict.run('manual'));
         const held = results.find((result) => result.held)?.held ?? null;
         setCleanupHold(held);
         const deleted = results.reduce((total, result) => total + result.deleted, 0);
         const reclaimedBytes = results.reduce((total, result) => total + result.reclaimedBytes, 0);
         setStorageUsageBytes(await estimateStorageUsage());
         setStoragePersisted(await isStoragePersisted());
         if (deleted > 0) {
            toast.success(t('SettingsDialog.storage.reclaimed', { count: deleted, mb: formatMegabytes(reclaimedBytes) }));
         } else if (held) {
            toast(t('SettingsDialog.storage.held', { count: held.count }));
         } else {
            // A clear, consistent toast (not a bare one): the sweep completing with nothing to free is still
            // feedback the action ran, so it must read as unmistakably as the reclaimed case.
            toast.success(t('SettingsDialog.storage.nothing'));
         }
      } catch {
         toast.error(t('SettingsDialog.storage.failed'));
      } finally {
         setIsReclaiming(false);
      }
   };

   return {
      // Destructive confirm dialogs
      isResetAppDialogOpen,
      setIsResetAppDialogOpen,
      isDeleteDrawerDialogOpen,
      setIsDeleteDrawerDialogOpen,
      handleAppReset,
      handleDeleteDrawer,
      // Full backup / restore
      handleExportBackup,
      handleRestoreBackupFile,
      handleConfirmRestore,
      isRestoreBackupDialogOpen,
      setIsRestoreBackupDialogOpen,
      // Migration + legacy backups
      isMigrationDialogOpen,
      setIsMigrationDialogOpen,
      isLegacyBackupDialogOpen,
      setIsLegacyBackupDialogOpen,
      isLegacyCharacterBackupDialogOpen,
      setIsLegacyCharacterBackupDialogOpen,
      legacyBlobRemovable,
      refreshLegacyBlobRemovable,
      legacyCharacterRemovable,
      refreshLegacyCharacterRemovable,
      // Storage usage + reclaim
      storageUsageBytes,
      storagePersisted,
      cleanupHold,
      isReclaiming,
      formatMegabytes,
      handleReclaimImageSpace,
   };
}
