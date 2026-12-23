// -- Component Imports --
import { CharacterTab } from './CharacterTab';
import { BoardTab } from './BoardTab';
import { NoteTab } from './NoteTab';
import { PdfTab } from './PdfTab';
import { MapTab } from './MapTab';

// -- Type Imports --
import type { ComponentType } from 'react';
import type { OpenTab, TabType } from '@/lib/character/tabManagerStore';

interface TabProps {
   tab: OpenTab;
   isActive: boolean;
}

const TABS: Record<TabType, ComponentType<TabProps>> = {
   character: CharacterTab,
   board: BoardTab,
   note: NoteTab,
   pdf: PdfTab,
   map: MapTab,
};

/**
 * A single tab in the desktop {@link import('./TabStrip').TabStrip}, dispatched by kind. All kinds share the
 * presentational {@link import('./TabShell').TabShell} (drag-to-reorder, active styling, close button),
 * so the strip treats every tab identically.
 *
 * @param props.tab - The tab descriptor (its `type` selects the kind, its `id` keys the store instance).
 * @param props.isActive - Whether this tab is the active one (drives the highlight).
 */
export function Tab({ tab, isActive }: TabProps) {
   const KindTab = TABS[tab.type];
   return <KindTab tab={tab} isActive={isActive} />;
}
