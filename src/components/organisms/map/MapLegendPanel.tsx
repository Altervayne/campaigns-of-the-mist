// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronDown, Eye, EyeOff, Pencil, Plus, SunDim, Trash2 } from 'lucide-react';

// -- Basic UI Imports --
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

// -- Component Imports --
import { QuickPinShape } from './QuickPinShape';
import { QuickPinTypeEditor } from './QuickPinTypeEditor';
import { MapLegendTagFilter } from './MapLegendTagFilter';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { MAP_FROST } from './mapChrome';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/*
 * The map legend: a left rail of tree-wide quick-pin types plus a Tags section listing the tags in use on the
 * current node. Every row is one eye toggle - a type toggles its stamps, a tag toggles the places carrying it -
 * and one panel-level dim/hide switch governs how every filtered item renders (faded, or removed). Reads as a
 * legend first; add/edit/delete are demoted to hover/secondary. Collapsible, with a dot on the collapsed header
 * while anything is filtered so faded/hidden items always have a visible cause. Section headers appear only when
 * both Types and Tags are populated, so a one-kind map reads as one clean list. Deleting a type also removes its
 * stamps across the whole tree, so it confirms first with the live stamp count. Shown once the tree has a type
 * OR a tag is in use on this node.
 */

export function MapLegendPanel({ inUseTagIds }: { inUseTagIds: ReadonlySet<string> }) {
   const { t } = useTranslation();
   const legend = useMapStore((state) => state.legend);
   const dimmedLegendKeys = useMapStore((state) => state.dimmedLegendKeys);
   const hiddenTagIds = useMapStore((state) => state.hiddenTagIds);
   const visibilityMode = useMapStore((state) => state.legendVisibilityMode);
   const { toggleLegendDim, clearLegendDim, clearHiddenTags, setLegendVisibilityMode, updateQuickPinType, deleteQuickPinType, countStampsOfType, createQuickPinType } = useMapActions();

   const hasInUseTags = inUseTagIds.size > 0;
   const hasTypes = legend.length > 0;
   const bothSections = hasTypes && hasInUseTags;

   const [expanded, setExpanded] = useState(true);
   const [editingKey, setEditingKey] = useState<string | null>(null);
   const [adding, setAdding] = useState(false);
   const [confirmDelete, setConfirmDelete] = useState<{ key: string; count: number } | null>(null);

   const askDelete = async (key: string) => {
      const count = await countStampsOfType(key);
      setConfirmDelete({ key, count });
   };

   const filterActive = dimmedLegendKeys.length > 0 || hiddenTagIds.length > 0;
   // One reset for both legend lanes: stamp dimming and tag hiding.
   const resetAll = () => { clearLegendDim(); clearHiddenTags(); };

   return (
      <div className={cn('absolute left-4 top-3 z-20 w-52 rounded-lg', MAP_FROST)} data-tutorial="map-legend">
         <div className="flex items-center justify-between px-2.5 py-1.5">
            <button type="button" onClick={() => setExpanded((v) => !v)} className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
               <ChevronDown className={cn('h-3.5 w-3.5 text-muted-foreground transition-transform', !expanded && '-rotate-90')} />
               {t('MapView.legend.title')}
               {hasTypes ? <span className="font-normal text-muted-foreground">({legend.length})</span> : null}
               {/* Collapsed + filtering: a dot marks any active filter, so faded/hidden items have a cause. */}
               {!expanded && filterActive ? <span className="h-1.5 w-1.5 rounded-full bg-primary" title={t('MapView.legend.filterActive')} aria-label={t('MapView.legend.filterActive')} /> : null}
            </button>
            {filterActive ? (
               <button type="button" onClick={resetAll} className="text-xs text-muted-foreground hover:text-foreground">
                  {t('MapView.legend.showAll')}
               </button>
            ) : null}
         </div>

         {expanded ? (
            <div className="flex flex-col gap-2 border-t border-border p-1.5">
               {hasTypes ? (
               <div className="flex flex-col gap-1">
               {bothSections ? <span className="px-1.5 text-xs font-medium text-muted-foreground">{t('MapView.legend.types')}</span> : null}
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

               {hasInUseTags ? (
                  <>
                     {bothSections ? <div className="border-t border-border" /> : null}
                     <MapLegendTagFilter inUseTagIds={inUseTagIds} showLabel={bothSections} />
                  </>
               ) : null}

               {/* Panel-level switch governing BOTH lanes: dimmed types and hidden tags fade, or vanish. */}
               <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                  <span className="px-1.5 text-xs text-muted-foreground">{t('MapView.legend.visibilityModeLabel')}</span>
                  <ToggleGroup
                     type="single"
                     size="sm"
                     variant="outline"
                     value={visibilityMode}
                     onValueChange={(value) => { if (value) setLegendVisibilityMode(value as 'dim' | 'hide'); }}
                     className="w-fit"
                     aria-label={t('MapView.legend.visibilityModeLabel')}
                  >
                     <ToggleGroupItem value="dim" className="gap-1 px-2 text-xs" title={t('MapView.legend.visibilityDimHint')}>
                        <SunDim className="h-3.5 w-3.5" />
                        {t('MapView.legend.visibilityDim')}
                     </ToggleGroupItem>
                     <ToggleGroupItem value="hide" className="gap-1 px-2 text-xs" title={t('MapView.legend.visibilityHideHint')}>
                        <EyeOff className="h-3.5 w-3.5" />
                        {t('MapView.legend.visibilityHide')}
                     </ToggleGroupItem>
                  </ToggleGroup>
               </div>
            </div>
         ) : null}
      </div>
   );
}
