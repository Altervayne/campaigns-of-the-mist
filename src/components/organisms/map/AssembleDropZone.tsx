// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Layers } from 'lucide-react';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/*
 * Visual layer for adding images to an assembly. The actual file-drop handlers live on the surface root (so
 * they never block layer manipulation); this renders the drag highlight and, while the assembly is empty, a
 * centered prompt with a pick button. Purely presentational, theme-tokened.
 */

interface AssembleDropZoneProps {
   empty: boolean;
   dragActive: boolean;
   onPick: () => void;
}

export function AssembleDropZone({ empty, dragActive, onPick }: AssembleDropZoneProps) {
   const { t } = useTranslation();

   return (
      <>
         {/* Drag highlight: a ring over the whole surface while a file is dragged in. */}
         {dragActive ? <div className="pointer-events-none absolute inset-0 z-10 border-2 border-dashed border-ring bg-accent/30" aria-hidden /> : null}

         {/* Empty-assembly prompt: the only interactive part, so layer dragging is never blocked. */}
         {empty ? (
            <div className="absolute inset-0 flex items-center justify-center p-8">
               <div className={cn('flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border-2 border-dashed p-10 text-center transition-colors', dragActive ? 'border-ring bg-accent/40' : 'border-border')}>
                  <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                     <Layers className="h-7 w-7" />
                  </span>
                  <div className="flex flex-col gap-1">
                     <span className="text-lg font-semibold text-foreground">{t('MapView.assemble.emptyTitle')}</span>
                     <span className="text-sm text-muted-foreground">{t('MapView.assemble.emptySubtitle')}</span>
                  </div>
                  <button
                     type="button"
                     onClick={onPick}
                     className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                     {t('MapView.assemble.addImages')}
                  </button>
               </div>
            </div>
         ) : null}
      </>
   );
}
