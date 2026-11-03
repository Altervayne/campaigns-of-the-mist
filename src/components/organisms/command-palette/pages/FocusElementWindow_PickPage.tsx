// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { Command } from 'cmdk';

// -- Icon Imports --
import { AppWindow } from 'lucide-react';

// -- Store Imports --
import { useElementWindowStore } from '@/lib/stores/elementWindowStore';

// -- Local Imports --
import { commonItemClass } from '../constants';

interface FocusElementWindow_PickPageProps {
   onSelect: (key: string) => void;
}

/** Lists the open element windows, front-most first, so one can be brought forward. */
export const FocusElementWindow_PickPage = ({ onSelect }: FocusElementWindow_PickPageProps) => {
   const { t } = useTranslation();
   const windows = useElementWindowStore((state) => state.windows);

   return (
      <Command.Group heading={t('CommandPalette.commands.focusElementWindow')}>
         {[...windows].reverse().map((entry) => {
            const label = entry.label.trim() || t('Tabs.untitled');
            return (
               <Command.Item key={entry.key} value={label} onSelect={() => onSelect(entry.key)} className={commonItemClass}>
                  <AppWindow className="mr-2 h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
               </Command.Item>
            );
         })}
      </Command.Group>
   );
};
