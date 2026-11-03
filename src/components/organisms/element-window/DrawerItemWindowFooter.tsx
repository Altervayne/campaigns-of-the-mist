// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Copy } from 'lucide-react';

// -- Component Imports --
import { Button } from '@/components/ui/button';
import { ElementWindowFooter } from './ElementWindowFooter';

interface DrawerItemWindowFooterProps {
   tombstoned: boolean;
   /** No content to copy yet (the row was never read). */
   copyDisabled: boolean;
   /** Saves the window's content as a new drawer item. */
   onCopy: () => void;
   onClose: () => void;
}

/**
 * The pinned footer of a drawer window. A live row offers Make a working copy; a tombstone offers Save a
 * copy of its last content, or Close. Both copies take the same path.
 */
export function DrawerItemWindowFooter({ tombstoned, copyDisabled, onCopy, onClose }: DrawerItemWindowFooterProps) {
   const { t } = useTranslation();
   if (tombstoned) {
      return (
         <ElementWindowFooter>
            <Button disabled={copyDisabled} onClick={onCopy}>
               <Copy />
               {t('ElementWindow.saveCopy')}
            </Button>
            <Button variant="outline" onClick={onClose}>
               {t('Common.close')}
            </Button>
         </ElementWindowFooter>
      );
   }
   return (
      <ElementWindowFooter>
         <Button disabled={copyDisabled} onClick={onCopy}>
            <Copy />
            {t('ElementWindow.makeWorkingCopy')}
         </Button>
      </ElementWindowFooter>
   );
}
