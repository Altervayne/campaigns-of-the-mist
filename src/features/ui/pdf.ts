// -- Icon Imports --
import { FileType } from 'lucide-react';

// -- Component Imports --
import { PdfLinkStep } from '@/components/molecules/links/PdfLinkStep';
import { PdfUndoRedoControls } from '@/components/molecules/PdfUndoRedoControls';
import { PdfWorkspaceCard } from '@/components/molecules/workspace-picker/PdfWorkspaceCard';
import { PdfPreview, PdfPreviewBadges } from '@/components/organisms/drawer/PdfPreview';
import { PdfTab } from '@/components/organisms/tabs/PdfTab';
import { PdfTabPreview } from '@/components/organisms/tabs/PdfTabPreview';
import { ActivePdfStoreProvider } from '@/lib/pdf/ActivePdfStoreProvider';

// -- Store and Hook Imports --
import { usePdfCommands } from '@/hooks/command-palette/usePdfCommands';
import { usePdfSidebar } from '@/hooks/sidebar/usePdfSidebar';
import { getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useActivePdfDocument } from '@/lib/pdf/useActivePdfDocument';

// -- Type Imports --
import type { FeatureUi } from './featureUi';

export const pdfUi: FeatureUi = {
   type: 'pdf',
   Tab: PdfTab,
   TabPreview: PdfTabPreview,
   dragIdentity: ({ id }) => ({ icon: FileType, name: getOrCreatePdfInstance(id).getState().doc?.title }),
   Provider: ActivePdfStoreProvider,
   UndoRedoControls: PdfUndoRedoControls,
   WorkspaceCard: PdfWorkspaceCard,
   drawerPreview: { itemType: 'PDF', Preview: PdfPreview, Badges: PdfPreviewBadges },
   linkPicker: { itemType: 'PDF', Step: PdfLinkStep },
   useActiveDocument: useActivePdfDocument,
   useCommands: usePdfCommands,
   useSidebar: usePdfSidebar,
};
