// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Pencil, Trash2 } from 'lucide-react';

// -- Component Imports --
import { ElementWindowBanner } from './ElementWindowBanner';

/** The banner of a drawer window: Source removed over a tombstone, Editing the saved item while unlocked. */
export function DrawerItemWindowBanner({ tombstoned, editing }: { tombstoned: boolean; editing: boolean }) {
   const { t } = useTranslation();
   if (tombstoned) {
      return (
         <ElementWindowBanner
            icon={Trash2}
            tone="destructive"
            title={t('ElementWindow.banner.sourceRemoved')}
            aside={t('ElementWindow.banner.readOnly')}
         />
      );
   }
   if (editing) return <ElementWindowBanner icon={Pencil} title={t('ElementWindow.banner.editingSaved')} />;
   return null;
}
