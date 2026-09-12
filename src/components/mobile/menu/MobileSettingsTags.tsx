// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MobileSettingsSubScreen } from '@/components/mobile/menu/MobileSettingsSubScreen';
import { MobileTagList } from '@/components/mobile/menu/MobileTagList';

interface MobileSettingsTagsProps {
	onBack?: () => void;
	onOpenEditor: (id: string) => void;
}

/**
 * The tag library settings screen: the active tags as tappable rows (create / edit / duplicate / export /
 * merge / delete) over the shared soft-delete restore section. One global library, so there is no scope
 * selector; tapping a row opens the editor through `onOpenEditor`.
 */
export default function MobileSettingsTags({ onBack, onOpenEditor }: MobileSettingsTagsProps) {
	const { t } = useTranslation();

	return (
		<MobileSettingsSubScreen title={t('SettingsShell.sections.tags')} description={t('SettingsDialog.tags.description')} onBack={onBack}>
			<MobileTagList onOpenEditor={onOpenEditor} />
		</MobileSettingsSubScreen>
	);
}
