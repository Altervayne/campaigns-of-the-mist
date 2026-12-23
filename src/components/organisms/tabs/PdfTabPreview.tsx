// -- React Imports --
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { useStore } from 'zustand';

// -- Component Imports --
import { TabPreviewChip } from './TabPreviewChip';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Store Imports --
import { getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';

// -- Constants --
import { PDF_VISUAL } from '@/lib/constants/gameVisuals';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';

/** A pdf tab while it is dragged. */
export function PdfTabPreview({ tab }: { tab: OpenTab }) {
   const { t } = useTranslation();
   const instance = useMemo(() => getOrCreatePdfInstance(tab.id), [tab.id]);
   const title = useStore(instance, (state) => state.doc?.title);
   const label = title && title.trim().length > 0 ? title : t('Tabs.untitledPdf');
   const PdfIcon = PDF_VISUAL.Icon;

   return (
      <TabPreviewChip
         label={label}
         icon={
            <div
               aria-hidden
               className={cn('ml-2 my-1.5 flex size-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-white/25', PDF_VISUAL.gradient)}
            >
               <PdfIcon className="h-4 w-4 text-white" />
            </div>
         }
      />
   );
}
