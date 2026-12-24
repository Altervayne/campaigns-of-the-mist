// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Plus } from 'lucide-react';

// -- Component Imports --
import { QuickPinShape } from './QuickPinShape';
import { QuickPinTypeEditor } from './QuickPinTypeEditor';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The "choose a quick pin" strip, shown while the quick subtype is armed: pick which legend type the next
 * stamp wears (arming it), or create a new type inline. Rides atop the toolbar column (positioned by the
 * toolbar). An empty legend opens straight into the creator. The armed type is kept selected for rapid
 * repeat stamping.
 */

export function QuickPinPicker() {
   const { t } = useTranslation();
   const legend = useMapStore((state) => state.legend);
   const armedLegendKey = useMapStore((state) => state.armedLegendKey);
   const { armLegendKey, createQuickPinType } = useMapActions();

   const [creating, setCreating] = useState(false);
   const showEditor = creating || legend.length === 0;

   return (
      <div className={cn('w-72 rounded-md p-2', MAP_FROST)} data-tutorial="map-tool-quick">
         {showEditor ? (
            <>
               <p className="mb-2 px-0.5 text-xs font-medium text-muted-foreground">{t('MapView.quickPin.newType')}</p>
               <QuickPinTypeEditor
                  submitLabel={t('MapView.quickPin.create')}
                  onSubmit={(draft) => { void createQuickPinType(draft); setCreating(false); }}
                  onCancel={() => setCreating(false)}
               />
            </>
         ) : (
            <>
               <p className="mb-1.5 px-0.5 text-xs font-medium text-muted-foreground">{t('MapView.quickPin.choose')}</p>
               <div className="flex flex-wrap gap-1.5">
                  {legend.map((type) => (
                     <button
                        key={type.key}
                        type="button"
                        onClick={() => armLegendKey(type.key)}
                        aria-pressed={armedLegendKey === type.key}
                        title={type.label}
                        className={cn(
                           'flex max-w-full items-center gap-1.5 rounded-sm border px-1.5 py-1 text-xs transition-colors',
                           armedLegendKey === type.key ? 'border-ring bg-accent text-foreground' : 'border-border text-muted-foreground hover:bg-accent hover:text-foreground',
                        )}
                     >
                        <QuickPinShape shape={type.shape} color={type.color} icon={type.icon} size={16} />
                        <span className="truncate">{type.label}</span>
                     </button>
                  ))}
                  <button
                     type="button"
                     onClick={() => setCreating(true)}
                     className="flex items-center gap-1 rounded-sm border border-dashed border-border px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                     <Plus className="h-3.5 w-3.5" />
                     {t('MapView.quickPin.newType')}
                  </button>
               </div>
            </>
         )}
      </div>
   );
}
