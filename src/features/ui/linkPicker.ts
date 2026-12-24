// -- Type Imports --
import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { LinkInsertTarget } from '@/lib/portals/buildLinkToken';
import type { GeneralItemType } from '@/lib/types/drawer';

/** The document a step starts from. */
export interface LinkPickerSource {
   id: string;
   name: string;
   pageCount?: number;
}

export interface LinkPickerStepProps {
   source: LinkPickerSource;
   fill?: boolean;
   onPick: (target: LinkInsertTarget, defaultName: string) => void;
   onBack: () => void;
}

/** What a feature adds to the link picker. Picking one of its rows opens its step in place of the list. */
export interface FeatureLinkPicker {
   /** The type of its drawer items, whose rows open the step. */
   readonly itemType?: GeneralItemType;
   /** A group of its own at the end of the list, for documents that are not found through the drawer. */
   readonly group?: {
      heading: string;
      Icon: LucideIcon;
      load: () => Promise<LinkPickerSource[]>;
   };
   readonly Step: ComponentType<LinkPickerStepProps>;
}
