// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronDown, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';

// -- Component Imports --
import { QuickPinShape } from './QuickPinShape';
import { QuickPinTypeEditor } from './QuickPinTypeEditor';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The map legend: a left rail of tree-wide quick-pin types, each with a dim-not-hide toggle (an eye that
 * fades a type's stamps on the map rather than removing them). Reads as a legend first; add/edit/delete are
 * demoted to hover/secondary. Collapsible. Deleting a type also removes its stamps across the whole tree, so
 * it confirms first with the live stamp count. Rendered only once the tree has at least one type (the first
 * type is minted from the quick tool's picker).
 */

export function MapLegendPanel() {
   const { t } = useTranslation();
   const legend = useMapStore((state) => state.legend);
   const dimmedLegendKeys = useMapStore((state) => state.dimmedLegendKeys);
   const { toggleLegendDim, clearLegendDim, updateQuickPinType, deleteQuickPinType, countStampsOfType, createQuickPinType } = useMapActions();

   const [expanded, setExpanded] = useState(true);
   const [editingKey, setEditingKey] = useState<string | null>(null);
   const [adding, setAdding] = useState(false);
   const [confirmDelete, setConfirmDelete] = useState<{ key: string; count: number } | null>(null);

   const askDelete = async (key: string) => {
      const count = await countStampsOfType(key);
      setConfirmDelete({ key, count });
   };

   const anyDimmed = dimmedLegendKeys.length > 0;

   return (
      <div className={cn('absolute left-4 top-16 z-20 w-52 rounded-lg', MAP_FROST)}>
         <div className="flex items-center justify-between px-2.5 py-1.5">
            <button type="button" onClick={() => setExpanded((v) => !v)} className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
               <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', !expanded && '-rotate-90')} />
               {t('MapView.legend.title')}
               <span className="font-normal text-muted-foreground">({legend.length})</span>
            </button>
            {anyDimmed ? (
               <button type="button" onClick={clearLegendDim} className="text-xs text-muted-foreground hover:text-foreground">
                  {t('MapView.legend.showAll')}
               </button>
            ) : null}
         </div>

         {expanded ? (
            <div className="border-t border-border p-1.5">
               <ul className="flex flex-col gap-0.5">
                  {legend.map((type) => {
                     const dimmed = dimmedLegendKeys.includes(type.key);
                     if (editingKey === type.key) {
                        return (
                           <li key={type.key} className="rounded-md bg-muted/40 p-2">
                              <QuickPinTypeEditor
                                 initial={type}
                                 submitLabel={t('Common.done')}
                                 onSubmit={(draft) => { void updateQuickPinType(type.key, draft); setEditingKey(null); }}
                                 onCancel={() => setEditingKey(null)}
                              />
                           </li>
                        );
                     }
                     if (confirmDelete?.key === type.key) {
                        return (
                           <li key={type.key} className="rounded-md bg-destructive/10 p-2 text-xs">
                              <p className="mb-2 text-foreground">
                                 {confirmDelete.count > 0 ? t('MapView.legend.deleteConfirmStamps', { label: type.label, count: confirmDelete.count }) : t('MapView.legend.deleteConfirm', { label: type.label })}
                              </p>
                              <div className="flex items-center justify-end gap-2">
                                 <button type="button" onClick={() => setConfirmDelete(null)} className="rounded-md px-2 py-1 font-medium text-muted-foreground hover:text-foreground">
                                    {t('Common.cancel')}
                                 </button>
                                 <button type="button" onClick={() => { void deleteQuickPinType(type.key); setConfirmDelete(null); }} className="rounded-md bg-destructive px-2 py-1 font-medium text-destructive-foreground">
                                    {t('MapView.legend.deleteAction')}
                                 </button>
                              </div>
                           </li>
                        );
                     }
                     return (
                        <li key={type.key} className={cn('group flex items-center gap-2 rounded-md px-1.5 py-1', dimmed && 'opacity-50')}>
                           <QuickPinShape shape={type.shape} color={type.color} icon={type.icon} size={18} />
                           <span className="flex-1 truncate text-sm text-foreground">{type.label}</span>
                           <button type="button" onClick={() => toggleLegendDim(type.key)} title={dimmed ? t('MapView.legend.show') : t('MapView.legend.dim')} aria-label={dimmed ? t('MapView.legend.show') : t('MapView.legend.dim')} className="text-muted-foreground hover:text-foreground">
                              {dimmed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                           </button>
                           <button type="button" onClick={() => setEditingKey(type.key)} title={t('Common.edit')} aria-label={t('Common.edit')} className="text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100">
                              <Pencil className="h-3.5 w-3.5" />
                           </button>
                           <button type="button" onClick={() => void askDelete(type.key)} title={t('MapView.legend.deleteAction')} aria-label={t('MapView.legend.deleteAction')} className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100">
                              <Trash2 className="h-3.5 w-3.5" />
                           </button>
                        </li>
                     );
                  })}
               </ul>

               {adding ? (
                  <div className="mt-1 rounded-md bg-muted/40 p-2">
                     <QuickPinTypeEditor
                        submitLabel={t('MapView.quickPin.create')}
                        onSubmit={(draft) => { void createQuickPinType(draft); setAdding(false); }}
                        onCancel={() => setAdding(false)}
                     />
                  </div>
               ) : (
                  <button type="button" onClick={() => setAdding(true)} className="mt-1 flex w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                     <Plus className="h-3.5 w-3.5" />
                     {t('MapView.legend.addType')}
                  </button>
               )}
            </div>
         ) : null}
      </div>
   );
}
