// -- React Imports --
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { MistSpinner } from '@/components/molecules/MistSpinner';

/** Body placeholder while an element loads; the window already has its final size, so nothing shifts on load. */
export function ElementWindowLoading() {
   const { t } = useTranslation();
   return <MistSpinner variant="disc" size={48} label={t('ElementWindow.loading')} className="text-muted-foreground" />;
}
