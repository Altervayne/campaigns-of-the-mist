// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

// -- Component Imports --
import { ColorPicker } from '@/components/molecules/color/ColorPicker';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/** The picker's starting hex when the tag has no color yet. */
const DEFAULT_PICK = '#6366f1';

/*
 * The optional per-tag accent color: a swatch button opening the shared picker in a popover, plus a clear action.
 * A null color shows a hatched "no color" swatch; picking commits continuously while a clear resets to null.
 */
export function TagColorField({ value, onChange }: { value: string | null; onChange: (color: string | null) => void }) {
   const { t } = useTranslation();
   const [open, setOpen] = useState(false);

   return (
      <div className="flex items-center gap-2">
         <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
               <button
                  type="button"
                  aria-label={t('SettingsDialog.tags.color')}
                  className={cn(
                     'h-8 w-8 shrink-0 cursor-pointer rounded-md border border-border',
                     !value && 'bg-[repeating-conic-gradient(theme(colors.muted.foreground/30%)_0_25%,transparent_0_50%)] bg-[length:10px_10px]',
                  )}
                  style={value ? { backgroundColor: value } : undefined}
               />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-2">
               <ColorPicker value={value ?? DEFAULT_PICK} onChange={(hex) => onChange(hex)} />
               <button
                  type="button"
                  onClick={() => { onChange(null); setOpen(false); }}
                  className="mt-2 w-full cursor-pointer rounded px-1 py-1 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
               >
                  {t('SettingsDialog.tags.noColor')}
               </button>
            </PopoverContent>
         </Popover>
         <span className="text-sm text-muted-foreground">{value ?? t('Common.none')}</span>
      </div>
   );
}
