// -- React Imports --
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ImagePlus, Layers } from 'lucide-react';

// -- Hook Imports --
import { useFileDrop } from '@/hooks/useFileDrop';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

/*
 * The empty map: a drop-zone plus an Import button, shown until an image is set. Dropping an image onto the
 * area or clicking Import both route through the same handler; a second action starts a multi-image assembly
 * on the blank node (the only entry point before an image exists). Chrome stays on theme tokens.
 */

const ACCEPTED_IMAGES = '.png,.jpg,.jpeg,.webp,.gif,.avif';

export function MapEmptyState({ onImport, onAssemble }: { onImport: (file: File) => void; onAssemble: () => void }) {
   const { t } = useTranslation();

   const onFiles = useCallback((files: File[]) => onImport(files[0]), [onImport]);
   const { getRootProps, getInputProps, isDragActive, openPicker } = useFileDrop({ onFiles, accept: ACCEPTED_IMAGES, noClick: true });

   return (
      <div {...getRootProps()} className="absolute inset-0 flex items-center justify-center p-8">
         <div
            className={cn(
               'flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border-2 border-dashed p-10 text-center transition-colors',
               isDragActive ? 'border-ring bg-accent/40' : 'border-border',
            )}
         >
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground">
               <ImagePlus className="h-7 w-7" />
            </span>
            <div className="flex flex-col gap-1">
               <span className="type-page-title text-foreground">{t('MapView.empty.title')}</span>
               <span className="text-sm text-muted-foreground">{t('MapView.empty.subtitle')}</span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
               <Button type="button" onClick={openPicker}>
                  {t('MapView.empty.importButton')}
               </Button>
               <Button type="button" variant="outline" onClick={onAssemble}>
                  <Layers />
                  {t('MapView.empty.assembleButton')}
               </Button>
            </div>
            <input {...getInputProps()} />
         </div>
      </div>
   );
}
