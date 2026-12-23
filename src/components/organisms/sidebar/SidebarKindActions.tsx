// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Utils Imports --
import { cn } from '@/lib/utils';
import { getWorkspaceKind } from '@/lib/workspaceKind/registry';

// -- Component Imports --
import { ContributionButton } from './ContributionButton';

// -- Type Imports --
import type { CapabilityBinding } from '@/hooks/sidebar/useSidebarBindings';
import type { WorkspaceCapability, WorkspaceContribution } from '@/lib/workspaceKind/contributions';
import type { TabType } from '@/lib/workspaceKind/tabTypes';

interface SidebarKindActionsProps {
   kind: TabType;
   isCollapsed: boolean;
   /** What runs each capability of `kind`. */
   bindings: Partial<Record<WorkspaceCapability, CapabilityBinding>>;
}

/** The commands of `kind` in order, cut where the section changes. */
function sectionsOf(kind: TabType): WorkspaceContribution[][] {
   const sections: WorkspaceContribution[][] = [];
   for (const contribution of [...(getWorkspaceKind(kind)?.contributions ?? [])].sort((a, b) => a.order - b.order)) {
      const current = sections.at(-1);
      if (current?.[0].section === contribution.section) current.push(contribution);
      else sections.push([contribution]);
   }
   return sections;
}

/** The commands the active kind of tab contributes, one block per section. */
export function SidebarKindActions({ kind, isCollapsed, bindings }: SidebarKindActionsProps) {
   return sectionsOf(kind).map((contributions) => {
      const { section, sectionAnchor } = contributions[0];
      return (
         <motion.section key={section} data-tutorial={sectionAnchor} layout transition={{ duration: 0.2 }} className={cn(
            "flex flex-col items-center gap-2",
            section === 'mode' ? "py-2" : "p-2",
            "bg-popover border-b border-border",
            section === 'mode' && (isCollapsed ? "px-0" : "px-2")
         )}>
            {contributions.map((contribution) => {
               const binding = bindings[contribution.capability];
               if (!binding) return null;
               if ('Control' in binding) return <binding.Control key={contribution.id} contribution={contribution} isCollapsed={isCollapsed} />;
               return <ContributionButton key={contribution.id} contribution={contribution} isCollapsed={isCollapsed} onClick={binding.run} isOn={binding.isOn} disabled={binding.disabled} />;
            })}
         </motion.section>
      );
   });
}
