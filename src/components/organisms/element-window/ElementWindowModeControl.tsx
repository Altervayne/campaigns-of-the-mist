// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Lock, LockOpen, Pencil } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { HEADER_ICON_BUTTON_CLASS } from './elementWindowStyles';
import { ON_LOOK } from '@/components/ui/buttonVariants';

export type ElementWindowModeKind = 'pencil' | 'lock';

/**
 * The single mode toggle in the title row. A pencil gates structural edits on a live element or a copy;
 * a padlock unlocks a saved drawer row. `active` means editing (pencil) or unlocked (padlock).
 */
export function ElementWindowModeControl({
   kind,
   active,
   disabled,
   onToggle,
}: {
   kind: ElementWindowModeKind;
   active: boolean;
   disabled?: boolean;
   onToggle: () => void;
}) {
   const { t } = useTranslation();
   const Icon = kind === 'pencil' ? Pencil : active ? LockOpen : Lock;
   const label = kind === 'pencil'
      ? t(active ? 'ElementWindow.mode.doneEditing' : 'ElementWindow.mode.edit')
      : t(active ? 'ElementWindow.mode.lock' : 'ElementWindow.mode.unlock');

   return (
      <button
         type="button"
         aria-label={label}
         aria-pressed={active}
         title={label}
         disabled={disabled}
         onClick={onToggle}
         className={cn(HEADER_ICON_BUTTON_CLASS, active && [ON_LOOK, 'hover:bg-secondary hover:text-secondary-foreground'])}
      >
         <Icon className="size-[15px]" />
      </button>
   );
}
