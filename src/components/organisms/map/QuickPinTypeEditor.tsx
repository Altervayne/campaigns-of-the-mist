// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { ShapePicker } from './ShapePicker';
import { IconPicker } from '@/components/molecules/IconPicker';
import { ColorPickerPopover } from '@/components/molecules/color/ColorPickerPopover';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Utils Imports --
import { resolvePortalIcon } from '@/lib/board/portalIcons';
import { readableTextColor } from '@/lib/color';
import { readRecentColors, pushRecentColor } from '@/lib/recentColors';

// -- Type Imports --
import type { QuickPinShapeKind, QuickPinType } from '@/lib/types/map';

/*
 * The inline creator/editor for a quick-pin legend TYPE: shape (via {@link ShapePicker}), optional icon
 * (shared portal catalog), colour (shared picker), and a name. One form for both create and edit - the
 * parent seeds `initial` and handles the submitted style. Discrete controls stage a pending value locally;
 * Save hands the whole style up at once.
 */

const QUICK_PALETTE = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#0f172a'] as const;

export interface QuickPinTypeDraft {
   shape: QuickPinShapeKind;
   icon?: string;
   color: string;
   label: string;
}

interface QuickPinTypeEditorProps {
   /** Seed for edit; omitted for a fresh type (defaults to a red dot). */
   initial?: Pick<QuickPinType, 'shape' | 'icon' | 'color' | 'label'>;
   submitLabel: string;
   onSubmit: (draft: QuickPinTypeDraft) => void;
   onCancel: () => void;
}

export function QuickPinTypeEditor({ initial, submitLabel, onSubmit, onCancel }: QuickPinTypeEditorProps) {
   const { t } = useTranslation();
   const [shape, setShape] = useState<QuickPinShapeKind>(initial?.shape ?? 'dot');
   const [icon, setIcon] = useState<string>(initial?.icon ?? '');
   const [color, setColor] = useState<string>(initial?.color ?? QUICK_PALETTE[0]);
   const [label, setLabel] = useState<string>(initial?.label ?? '');
   const [colorOpen, setColorOpen] = useState(false);
   const [iconOpen, setIconOpen] = useState(false);

   const IconPreview = icon ? resolvePortalIcon(icon) : null;
   const trimmed = label.trim();

   const submit = () => {
      if (!trimmed) return;
      if (!(QUICK_PALETTE as readonly string[]).includes(color)) pushRecentColor(color);
      onSubmit({ shape, color, label: trimmed, ...(icon ? { icon } : {}) });
   };

   return (
      <div className="flex flex-col gap-2.5">
         <ShapePicker value={shape} color={color} onPick={setShape} />

         <div className="flex items-center gap-2">
            <ColorPickerPopover
               open={colorOpen}
               onOpenChange={setColorOpen}
               activeColor={color}
               palette={QUICK_PALETTE}
               recent={readRecentColors()}
               recentLabel={t('BoardView.recentColors')}
               onApply={(next) => { if (next) setColor(next); }}
               trigger={
                  <button type="button" title={t('MapView.quickPin.colorLabel')} aria-label={t('MapView.quickPin.colorLabel')} className="h-8 w-8 shrink-0 rounded-sm border border-border" style={{ backgroundColor: color }} />
               }
            />
            <Popover open={iconOpen} onOpenChange={setIconOpen}>
               <PopoverTrigger asChild>
                  <button type="button" className="flex h-8 items-center gap-1.5 rounded-sm border border-border px-2 text-sm text-foreground hover:bg-accent">
                     {IconPreview ? (
                        // eslint-disable-next-line react-hooks/static-components
                        <IconPreview className="h-4 w-4" style={{ color: readableTextColor(color) }} />
                     ) : null}
                     <span className="text-xs text-muted-foreground">{icon ? t('MapView.quickPin.iconChange') : t('MapView.quickPin.iconSet')}</span>
                  </button>
               </PopoverTrigger>
               <PopoverContent align="start" className="w-64 p-0">
                  <IconPicker value={icon} onPick={(next) => { setIcon(next); setIconOpen(false); }} />
               </PopoverContent>
            </Popover>
            {icon ? (
               <button type="button" onClick={() => setIcon('')} className="text-xs text-muted-foreground hover:text-foreground">
                  {t('MapView.quickPin.iconClear')}
               </button>
            ) : null}
         </div>

         <input
            type="text"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
            placeholder={t('MapView.quickPin.namePlaceholder')}
            aria-label={t('MapView.quickPin.nameLabel')}
            autoFocus
            className="h-8 rounded-sm border border-border bg-background px-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
         />

         <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onCancel} className="rounded-sm px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground">
               {t('Common.cancel')}
            </button>
            <button type="button" onClick={submit} disabled={!trimmed} className="rounded-sm bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50">
               {submitLabel}
            </button>
         </div>
      </div>
   );
}
