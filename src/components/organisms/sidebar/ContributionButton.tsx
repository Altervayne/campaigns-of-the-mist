// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { SidebarButton } from '../../molecules/SidebarButton';

// -- Constants --
import { CONTRIBUTION_ICONS } from './contributionIcons';

// -- Type Imports --
import type { WorkspaceContribution } from '@/lib/workspaceKind/contributions';

interface ContributionButtonProps {
   contribution: WorkspaceContribution;
   isCollapsed: boolean;
   onClick: () => void;
   /** Whether a toggle is on. Absent for a plain command. */
   isOn?: boolean;
   disabled?: boolean;
}

/** The sidebar button of one contribution. A toggle goes muted while it is on. */
export function ContributionButton({ contribution, isCollapsed, onClick, isOn, disabled }: ContributionButtonProps) {
   const { t } = useTranslation();
   const { icon, label } = isOn === false && contribution.whenOff ? contribution.whenOff : contribution;
   const variant = contribution.section === 'destructive' ? 'destructive' : isOn ? 'secondary' : 'default';

   return (
      <SidebarButton data-tutorial={contribution.tutorialAnchor} isCollapsed={isCollapsed} onClick={onClick} variant={variant} disabled={disabled} Icon={CONTRIBUTION_ICONS[icon]}>
         {t(label)}
      </SidebarButton>
   );
}
