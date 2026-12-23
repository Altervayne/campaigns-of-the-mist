// -- Store Imports --
import { useAppGeneralStateActions } from '@/lib/stores/appGeneralStateStore';

/** Opens the settings hub on a given section. */
export function useOpenSettingsSection(): (section: string) => void {
   const { setSettingsOpen, setSettingsInitialSection } = useAppGeneralStateActions();

   // Deep-link the hub to a section (What's new / About / Learn), mirroring the sidebar doors.
   const openSettingsSection = (section: string) => {
      setSettingsInitialSection(section);
      setSettingsOpen(true);
   };

   return openSettingsSection;
}
