// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';

// -- Store and Hook Imports --
import { useAppSettingsStore } from '@/lib/stores/appSettingsStore';
import { runSweep, estimateStorageUsage } from '@/lib/assets/assetGarbageCollector';
import { isStoragePersisted } from '@/lib/storage/persistentStorage';
import { runPdfSweep } from '@/lib/pdf/pdfGarbageCollector';
import { runMapSweep } from '@/lib/maps/mapGarbageCollector';
import { runMapTileSweep } from '@/lib/maps/mapTileGarbageCollector';
import { runMapTileEviction } from '@/lib/maps/mapTileEviction';
import { useMapStore } from '@/lib/stores/mapStore';
import { clearWorkspace } from '@/lib/character/workspaceSession';
import { clearAllDrawerData } from '@/lib/drawer/drawerRepository';
import { drawerCommandEngine } from '@/lib/drawer/drawerCommandEngine';
import { getLegacyBlobRemovalState } from '@/lib/drawer/runDrawerMigration';
import { getCharacterLegacyBlobRemovalState } from '@/lib/character/runCharacterMigration';
import { useLegacyBlobRemovable } from '@/hooks/useLegacyBlobRemovable';
import { clearAllNonMetaTables, exportFullBackup, parseFullBackup, applyFullBackup, NewerBackupError, type FullBackupFile } from '@/lib/backup/fullBackup';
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
         await exportFullBackup();
         toast.success(t('Notifications.backup.exported'));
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

   // Refresh the usage + persistence readout when the consuming screen mounts.
   useEffect(() => {
      let active = true;
      void estimateStorageUsage().then((usage) => {
         if (active) setStorageUsageBytes(usage);
      });
      void isStoragePersisted().then((persisted) => {
         if (active) setStoragePersisted(persisted);
      });
      return () => { active = false; };
   }, []);

   const formatMegabytes = (bytes: number): string => (bytes / (1024 * 1024)).toFixed(1);

   const handleReclaimImageSpace = async () => {
      setIsReclaiming(true);
      try {
         // Reclaim images, PDFs, and map images + tiles together: parallel collectors, one combined readout.
         const [images, pdfs, maps, tiles] = await Promise.all([
            runSweep('manual'),
            runPdfSweep('manual'),
            runMapSweep('manual'),
            runMapTileSweep('manual'),
         ]);
         // Orphans cleared; now trim the full-res tile cache if still over the cap, sparing the open map.
         const evicted = await runMapTileEviction('manual', useMapStore.getState().map?.imageAssetHash ?? null);
         const deleted = images.deleted + pdfs.deleted + maps.deleted + tiles.deleted + evicted.deleted;
         const reclaimedBytes =
            images.reclaimedBytes + pdfs.reclaimedBytes + maps.reclaimedBytes + tiles.reclaimedBytes + evicted.reclaimedBytes;
         setStorageUsageBytes(await estimateStorageUsage());
         setStoragePersisted(await isStoragePersisted());
         if (deleted > 0) {
            toast.success(t('SettingsDialog.storage.reclaimed', { count: deleted, mb: formatMegabytes(reclaimedBytes) }));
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
      isReclaiming,
      formatMegabytes,
      handleReclaimImageSpace,
   };
}
