// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

/** A destructive action waiting for a yes. The texts are translation keys. */
export interface ConfirmDialog {
   id: string;
   isOpen: boolean;
   title: string;
   description: string;
   confirmLabel: string;
   onConfirm: () => void;
   /** Runs when the dialog closes, confirmed or not. */
   onClose: () => void;
}

/** The sidebar's destructive confirms, one dialog each. */
export function SidebarUpdateDialogs({ dialogs }: { dialogs: ConfirmDialog[] }) {
   const { t } = useTranslation();

   return dialogs.map(({ id, isOpen, title, description, confirmLabel, onConfirm, onClose }) => (
      <AlertDialog key={id} open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
         <AlertDialogContent>
            <AlertDialogHeader>
               <AlertDialogTitle>{t(title)}</AlertDialogTitle>
               <AlertDialogDescription>{t(description)}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel className="cursor-pointer">{t('Common.cancel')}</AlertDialogCancel>
               <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer" onClick={onConfirm}>{t(confirmLabel)}</AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   ));
}
