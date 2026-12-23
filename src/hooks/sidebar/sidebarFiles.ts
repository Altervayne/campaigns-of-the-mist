// -- Library Imports --
import toast from 'react-hot-toast';

// -- Utils Imports --
import { importFromFile } from '@/lib/utils/export-import';
import { importErrorKey } from '@/lib/utils/importCompatibility';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { ExportableItemType, ExportFile } from '@/lib/utils/export-import';

/** What an import does with each type of file it takes. */
export type FileOpeners = Partial<Record<ExportableItemType, (file: ExportFile) => void | Promise<void>>>;

/** Reads `file` and hands it to the opener of its type. Reports a type with no opener, and any failure. */
export async function openPickedFile(file: File, openers: FileOpeners, t: TFunction): Promise<void> {
   try {
      const imported = await importFromFile(file);
      const open = openers[imported.fileType];
      if (open) await open(imported);
      else toast.error(t('Notifications.general.importFailed'));
   } catch (error) {
      console.error('Failed to import file:', error);
      toast.error(t(importErrorKey(error)));
   }
}

interface UpdateRequest {
   fileType: ExportableItemType;
   /** Whether there is a document to update, asked once the file is read. */
   hasTarget: () => boolean;
   /** Keeps the file for the confirm. */
   stash: (file: ExportFile) => void;
   /** The message key for a file that cannot be read. */
   errorKey?: (error: unknown) => string;
}

/** Reads the file picked to update the open document and stashes it. Reports any other type, and any failure. */
export async function readUpdateFile(file: File, { fileType, hasTarget, stash, errorKey = importErrorKey }: UpdateRequest, t: TFunction): Promise<void> {
   try {
      const imported = await importFromFile(file);
      if (imported.fileType === fileType && hasTarget()) stash(imported);
      else toast.error(t('Notifications.general.importFailed'));
   } catch (error) {
      console.error('Failed to read update file:', error);
      toast.error(t(errorKey(error)));
   }
}
