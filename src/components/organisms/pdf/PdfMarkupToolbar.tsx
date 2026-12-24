// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Eraser, Highlighter, MessageSquare, MousePointer2, Pen, SquareDashed, Type } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

// -- Component Imports --
import { StrokeWidthSelector } from '@/components/molecules/board/draw/StrokeWidthSelector';
import { InkColorControl } from '@/components/molecules/board/draw/InkColorControl';
import { ON_LOOK } from '@/components/ui/buttonVariants';

// -- Type Imports --
import type { PdfHighlightMode, PdfTool } from '@/lib/stores/pdfStore';
import type { ReactNode } from 'react';

/*
 * The markup pill: stacks above the reader's nav/zoom bar while markup mode is on. It carries the tool
 * axis (select / pen / eraser / highlight / comment) and each tool's own controls (pen width + ink, highlight
 * fill, comment color, the selected mark's recolor). Undo/redo live in the sidebar with every other surface.
 * Chrome uses theme tokens; the mark colors are user content, so the swatches show the hex.
 */

interface PdfMarkupToolbarProps {
   tool: PdfTool;
   onToolChange: (tool: PdfTool) => void;
   penColor: string;
   onPenColorChange: (color: string) => void;
   penWidth: number;
   onPenWidthChange: (width: number) => void;
   highlightColor: string;
   onHighlightColorChange: (color: string) => void;
   highlightMode: PdfHighlightMode;
   onHighlightModeChange: (mode: PdfHighlightMode) => void;
   commentColor: string;
   onCommentColorChange: (color: string) => void;
   /** The selected mark's ink while the select tool is armed, or null when nothing is selected. */
   selectedColor: string | null;
   onRecolorSelected: (color: string) => void;
}

export function PdfMarkupToolbar({ tool, onToolChange, penColor, onPenColorChange, penWidth, onPenWidthChange, highlightColor, onHighlightColorChange, highlightMode, onHighlightModeChange, commentColor, onCommentColorChange, selectedColor, onRecolorSelected }: PdfMarkupToolbarProps) {
   const { t } = useTranslation();

   return (
      <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center">
         <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-border bg-card/95 px-1.5 py-1 text-card-foreground shadow-md backdrop-blur-sm">
            <ToolButton title={t('PdfMarkup.select')} active={tool === 'select'} onClick={() => onToolChange('select')}>
               <MousePointer2 className="h-4 w-4" />
            </ToolButton>
            <ToolButton title={t('PdfMarkup.pen')} active={tool === 'pen'} onClick={() => onToolChange('pen')}>
               <Pen className="h-4 w-4" />
            </ToolButton>
            <ToolButton title={t('PdfMarkup.eraser')} active={tool === 'eraser'} onClick={() => onToolChange('eraser')}>
               <Eraser className="h-4 w-4" />
            </ToolButton>
            <ToolButton title={t('PdfMarkup.highlight')} active={tool === 'highlight'} onClick={() => onToolChange('highlight')}>
               <Highlighter className="h-4 w-4" />
            </ToolButton>
            <ToolButton title={t('PdfMarkup.comment')} active={tool === 'comment'} onClick={() => onToolChange('comment')}>
               <MessageSquare className="h-4 w-4" />
            </ToolButton>

            {tool === 'select' && selectedColor !== null ? (
               <>
                  <div className="mx-0.5 h-5 w-px shrink-0 bg-border" />
                  <InkColorControl color={selectedColor} title={t('PdfMarkup.markColor')} onApply={(color) => color && onRecolorSelected(color)} />
               </>
            ) : null}
            {tool === 'pen' ? (
               <>
                  <div className="mx-0.5 h-5 w-px shrink-0 bg-border" />
                  <StrokeWidthSelector width={penWidth} onInput={onPenWidthChange} />
                  <InkColorControl color={penColor} title={t('PdfMarkup.inkColor')} onApply={(color) => color && onPenColorChange(color)} />
               </>
            ) : null}
            {tool === 'highlight' ? (
               <>
                  <div className="mx-0.5 h-5 w-px shrink-0 bg-border" />
                  <div className="flex items-center gap-0.5" role="group" aria-label={t('PdfMarkup.highlightMode')}>
                     <ToolButton title={t('PdfMarkup.highlightText')} active={highlightMode === 'text'} onClick={() => onHighlightModeChange('text')}>
                        <Type className="h-4 w-4" />
                     </ToolButton>
                     <ToolButton title={t('PdfMarkup.highlightRegion')} active={highlightMode === 'region'} onClick={() => onHighlightModeChange('region')}>
                        <SquareDashed className="h-4 w-4" />
                     </ToolButton>
                  </div>
                  <div className="mx-0.5 h-5 w-px shrink-0 bg-border" />
                  <InkColorControl color={highlightColor} title={t('PdfMarkup.highlightColor')} onApply={(color) => color && onHighlightColorChange(color)} />
               </>
            ) : null}
            {tool === 'comment' ? (
               <>
                  <div className="mx-0.5 h-5 w-px shrink-0 bg-border" />
                  <InkColorControl color={commentColor} title={t('PdfMarkup.commentColor')} onApply={(color) => color && onCommentColorChange(color)} />
               </>
            ) : null}
         </div>
      </div>
   );
}

/** A square icon button in the pill; the armed tool reads as pressed. */
function ToolButton({ title, active, onClick, children }: { title: string; active: boolean; onClick: () => void; children: ReactNode }) {
   return (
      <button
         type="button"
         title={title}
         aria-label={title}
         aria-pressed={active}
         onClick={onClick}
         className={cn(
            'flex size-7 shrink-0 cursor-pointer items-center justify-center rounded text-card-foreground hover:bg-muted',
            active && ON_LOOK,
         )}
      >
         {children}
      </button>
   );
}
