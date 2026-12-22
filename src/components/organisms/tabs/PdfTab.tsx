// -- React Imports --
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { useStore } from 'zustand';

// -- Icon Imports --
import { FileClock, Highlighter } from 'lucide-react';

// -- Component Imports --
import { TabShell } from './TabShell';
import { CloseTabDialog } from '@/components/organisms/dialogs/CloseTabDialog';

// -- Store Imports --
import { getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';
import { useTabManagerActions, useTabManagerStore } from '@/lib/character/tabManagerStore';

// -- Utils Imports --
import { hasAnnotations } from '@/lib/pdf/annotations';
import { isPlaceholderPdf } from '@/lib/pdf/pdfPlaceholder';

// -- Constants --
import { PDF_VISUAL } from '@/lib/constants/gameVisuals';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Type Imports --
import type { OpenTab } from '@/lib/character/tabManagerStore';

/**
 * A pdf tab. Its label is live-bound to that pdf's OWN store instance from the pdf registry (never
 * the character registry - a pdf id would mint a junk character instance). It shows a document glyph
 * rather than a game crest.
 *
 * Annotations autosave onto the drawer copy, which survives a close, so closing is silent. The unsaved-changes
 * warning shows only when they cannot be stored or the drawer copy is gone; cancelling it keeps the tab with them.
 * Saving it then files the pdf again.
 *
 * @param props.tab - The tab descriptor (its `id` is the pdf id keying the pdf store).
 * @param props.isActive - Whether this tab is the active one (drives the highlight).
 */
export function PdfTab({ tab, isActive }: { tab: OpenTab; isActive: boolean }) {
   const { t } = useTranslation();
   const { setActiveTab, closeTab, requestCloseTab, cancelCloseTab } = useTabManagerActions();

   const instance = useMemo(() => getOrCreatePdfInstance(tab.id), [tab.id]);
   const title = useStore(instance, (state) => state.doc?.title);
   const annotated = useStore(instance, (state) => hasAnnotations(state.doc));
   const needsFile = useStore(instance, (state) => isPlaceholderPdf(state.doc));
   const label = title && title.trim().length > 0 ? title : t('Tabs.untitledPdf');

   const isCloseDialogOpen = useTabManagerStore((state) => state.pendingCloseTabId === tab.id);

   const PdfIcon = PDF_VISUAL.Icon;
   const icon = (
      <span
         aria-hidden
         className={cn('flex size-7 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-white/25', PDF_VISUAL.gradient)}
      >
         <PdfIcon className="h-4 w-4 text-white" />
      </span>
   );

   // Trailing marker, matching the drawer card. A placeholder awaiting its file takes priority over the
   // annotated mark (a placeholder keeps its annotations, so both can apply) - needs-file is the signpost.
   const trailing = needsFile ? (
      <FileClock className="size-3.5 shrink-0 opacity-70" aria-label={t('PdfView.repair.needsFileBadge')} />
   ) : annotated ? (
      <Highlighter className="size-3.5 shrink-0 opacity-70" aria-label={t('PdfMarkup.annotatedBadge')} />
   ) : undefined;

   return (
      <>
         <TabShell
            tabId={tab.id}
            label={label}
            leadingIcon={icon}
            trailing={trailing}
            isActive={isActive}
            onActivate={() => setActiveTab(tab.id)}
            onRequestClose={() => { void requestCloseTab(tab.id); }}
         />
         <CloseTabDialog
            isOpen={isCloseDialogOpen}
            onOpenChange={(open) => { if (!open) cancelCloseTab(); }}
            name={label}
            onConfirm={() => closeTab(tab.id)}
         />
      </>
   );
}
