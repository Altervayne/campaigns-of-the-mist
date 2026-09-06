// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import {
   AlertDialog,
   AlertDialogAction,
   AlertDialogCancel,
   AlertDialogContent,
   AlertDialogDescription,
   AlertDialogFooter,
   AlertDialogHeader,
   AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';

/*
 * The destructive confirm for a re-link that would reap an owned sub-area's content. Naming the content it will
 * remove, and pointing at Extract as the non-destructive escape hatch one menu-item away. Confirming reaps the
 * old subtree (snapshot-backed) and links the region; the host fires an Undo toast. Owned-empty re-links skip
 * this entirely.
 */

interface MapRegionReplaceConfirmProps {
   regionLabel: string;
   targetName: string;
   /** Places (nested regions + pins) the reap removes. Zero when the child is non-empty only from an image, assembly, or nested nodes. */
   placeCount: number;
   onReplace: () => void;
   onCancel: () => void;
}

export function MapRegionReplaceConfirm({ regionLabel, targetName, placeCount, onReplace, onCancel }: MapRegionReplaceConfirmProps) {
   const { t } = useTranslation();
   // Name the place count when there is one; otherwise a generic phrasing, since "0 places" would misread non-place content.
   const bodyKey = placeCount > 0 ? 'MapView.replaceConfirm.body' : 'MapView.replaceConfirm.bodyGeneric';
   return (
      <AlertDialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
         <AlertDialogContent>
            <AlertDialogHeader>
               <AlertDialogTitle>{t('MapView.replaceConfirm.title')}</AlertDialogTitle>
               <AlertDialogDescription>
                  {t(bodyKey, { name: regionLabel.trim() || t('MapView.region.untitled'), map: targetName, count: placeCount })}
               </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
               <AlertDialogCancel onClick={onCancel}>{t('Common.cancel')}</AlertDialogCancel>
               <AlertDialogAction className={buttonVariants({ variant: 'destructive' })} onClick={onReplace}>
                  {t('MapView.replaceConfirm.confirm')}
               </AlertDialogAction>
            </AlertDialogFooter>
         </AlertDialogContent>
      </AlertDialog>
   );
}
