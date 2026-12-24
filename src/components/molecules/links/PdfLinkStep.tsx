// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { FileType, Hash, Minus, Plus } from 'lucide-react';

// -- Local Imports --
import { LinkPickerStep } from './LinkPickerStep';
import { STEP_ITEM_CLASS } from './linkPickerStyles';

// -- Type Imports --
import type { LinkPickerStepProps } from '@/features/ui/linkPicker';

/**
 * The second step after a PDF is picked: link the whole document (the default), or a specific page. The page
 * input is clamped to `[1, pageCount]`; an empty or non-numeric value falls back to the whole document. Enter
 * confirms. Chrome, not paper - it floats on the same app-theme tokens as the list it replaces.
 */
export function PdfLinkStep({ source, fill, onPick, onBack }: LinkPickerStepProps) {
   const { t } = useTranslation();
   const [pageText, setPageText] = useState('');
   const pageCount = source.pageCount ?? 1;

   const pickWholeDocument = (): void => onPick({ kind: 'entity', entity: 'pdf', id: source.id }, source.name);

   // A valid in-range page links to it; empty or out-of-range falls back to the whole document.
   const confirm = (): void => {
      const page = Number.parseInt(pageText, 10);
      if (Number.isFinite(page) && page >= 1 && page <= pageCount) onPick({ kind: 'entity', entity: 'pdf', id: source.id, page }, `${source.name} · p.${page}`);
      else pickWholeDocument();
   };

   // Digits only, capped at the page count; empty stays empty (falls back to the whole document).
   const setClampedPage = (raw: string): void => {
      const digits = raw.replace(/\D/g, '');
      setPageText(digits === '' ? '' : String(Math.min(Number.parseInt(digits, 10), pageCount)));
   };
   const stepPage = (delta: number): void => {
      const current = Number.parseInt(pageText, 10);
      const base = Number.isFinite(current) ? current : 0;
      setPageText(String(Math.min(pageCount, Math.max(1, base + delta))));
   };

   return (
      <LinkPickerStep title={source.name} fill={fill} onBack={onBack}>
         <div className="flex flex-col gap-1 p-1">
            <button type="button" onClick={pickWholeDocument} className={STEP_ITEM_CLASS}>
               <FileType className="h-4 w-4 shrink-0" />
               <span className="truncate">{t('NoteView.linkPicker.pdfPage.wholeDocument')}</span>
            </button>
            <div className="flex items-center gap-2 px-2 py-1.5">
               <span className="shrink-0 text-xs font-medium text-muted-foreground">{t('NoteView.linkPicker.pdfPage.pageLabel')}</span>
               {/* A bespoke stepper, not a native number input - no OS spinner chrome. */}
               <div className="flex min-w-0 flex-1 items-center rounded-md border border-border focus-within:border-primary">
                  <button
                     type="button"
                     aria-label={t('NoteView.linkPicker.pdfPage.decrement')}
                     onClick={() => stepPage(-1)}
                     className="flex h-7 w-7 shrink-0 items-center justify-center rounded-l-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                     <Minus className="h-3.5 w-3.5" />
                  </button>
                  <input
                     type="text"
                     inputMode="numeric"
                     value={pageText}
                     onChange={(event) => setClampedPage(event.target.value)}
                     onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                           event.preventDefault();
                           confirm();
                        }
                     }}
                     placeholder={t('NoteView.linkPicker.pdfPage.pagePlaceholder')}
                     className="min-w-0 flex-1 border-x border-border bg-transparent px-2 py-1 text-center text-sm text-popover-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                  <button
                     type="button"
                     aria-label={t('NoteView.linkPicker.pdfPage.increment')}
                     onClick={() => stepPage(1)}
                     className="flex h-7 w-7 shrink-0 items-center justify-center rounded-r-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                     <Plus className="h-3.5 w-3.5" />
                  </button>
               </div>
               <span className="shrink-0 text-xs text-muted-foreground">{t('NoteView.linkPicker.pdfPage.ofCount', { count: pageCount })}</span>
            </div>
            <button type="button" onClick={confirm} className={STEP_ITEM_CLASS}>
               <Hash className="h-4 w-4 shrink-0" />
               <span className="truncate">{t('NoteView.linkPicker.pdfPage.linkToPage')}</span>
            </button>
         </div>
      </LinkPickerStep>
   );
}
