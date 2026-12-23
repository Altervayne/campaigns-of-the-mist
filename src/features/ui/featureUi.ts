// -- Type Imports --
import type { ComponentType, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { FeatureTabType } from '@/features/feature';
import type { ScopedCommand } from '@/hooks/useCommandPaletteActions';
import type { KindBindings } from '@/hooks/sidebar/useSidebarBindings';
import type { PickFile } from '@/hooks/sidebar/useFilePicker';
import type { FileOpeners } from '@/hooks/sidebar/sidebarFiles';
import type { useSaveToDrawer } from '@/hooks/useSaveToDrawer';
import type { ConfirmDialog } from '@/components/organisms/sidebar/SidebarUpdateDialogs';
import type { DemoHandle, DemoKind } from '@/lib/tutorial/demo/demoContentHandler';
import type { TutorialAction, TutorialDefinition } from '@/lib/tutorial/tutorialTypes';
import type { DrawerItem, GeneralItemType } from '@/lib/types/drawer';
import type { OpenTab } from '@/lib/character/tabManagerStore';
import type { TabType } from '@/lib/workspaceKind/tabTypes';

/*
 * What a feature adds to the interface. `@features/ui` resolves to the list of the build's mode, like `@features`,
 * and is apart from it because these parts import the tab store, which reads `@features` as it loads.
 *
 * A build's list never changes, so calling a hook of every entry in a loop keeps a constant order.
 */

type SaveToDrawer = ReturnType<typeof useSaveToDrawer>;

/** The document a feature shows in the active tab, and its saved drawer item. */
export interface ActiveDocument {
   drawerItemId: string | null;
}

/** Palette entries by the place they take in the list: a group of their own, or among the entries every build has. */
export type FeatureCommands = Partial<Record<'own' | 'newTab' | 'import' | 'export' | 'findInDrawer', ScopedCommand[]>>;

export interface FeatureSidebar {
   bindings: KindBindings;
   /** What importing a file of its own from the main menu does. */
   openers?: FileOpeners;
   dialog?: ConfirmDialog;
}

/** Fills the card of a drawer item. The card keeps its spinner until `onReady`. */
export interface FeatureDrawerPreview {
   itemType: GeneralItemType;
   Preview: ComponentType<{ item: DrawerItem; onReady?: () => void }>;
   /** Chips drawn over the preview at their own size. */
   Badges?: ComponentType<{ item: DrawerItem }>;
}

export interface FeatureTutorial {
   definitions: readonly TutorialDefinition[];
   runAction: (action: Extract<TutorialAction, { type: FeatureTabType }>['action']) => void | Promise<void>;
   /** Calls `check` whenever the state its steps wait on changes. */
   subscribe: (check: () => void) => () => void;
   demo: {
      kind: DemoKind;
      seed: (prior: DemoHandle['prior'], priorWorkspaceRaw: string | null) => Promise<DemoHandle>;
      teardown: (handle: DemoHandle) => Promise<void>;
   };
}

export interface FeatureUi {
   readonly type: FeatureTabType;
   readonly Tab: ComponentType<{ tab: OpenTab; isActive: boolean }>;
   /** The tab while it is dragged. */
   readonly TabPreview: ComponentType<{ tab: OpenTab }>;
   /** The glyph and name shown beside the cursor while its tab is dragged. */
   readonly dragIdentity?: (id: string) => { icon: LucideIcon; name?: string };
   /** Wraps the app, for what the feature reads through context. */
   readonly Provider?: ComponentType<{ children: ReactNode }>;
   readonly UndoRedoControls: ComponentType<{ isCollapsed: boolean }>;
   /** Its card in the new tab chooser. */
   readonly WorkspaceCard: ComponentType<{ onChoose?: () => void }>;
   readonly drawerPreview: FeatureDrawerPreview;
   /** `null` while the active tab is not one of its own. */
   readonly useActiveDocument: () => ActiveDocument | null;
   readonly useCommands: (saves: SaveToDrawer) => FeatureCommands;
   readonly useSidebar: (args: { saves: SaveToDrawer; pickFile: PickFile }) => FeatureSidebar;
   readonly tutorial?: FeatureTutorial;
}

/** One value per kind of tab. A kind that belongs to a feature is absent without it. */
export type PerTabType<Value> = Record<Exclude<TabType, FeatureTabType>, Value> & Partial<Record<FeatureTabType, Value>>;
