// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { ChevronLeft } from 'lucide-react';

// -- Component Imports --
import { IconButton } from '@/components/ui/icon-button';
import { Scroller } from '@/components/ui/Scroller';
import MarkdownContent from '@/components/molecules/MarkdownContent';

// -- Localization Imports --
import { buildLocalizationCreditsMarkdown } from '@/i18n/locales';

interface MobileAboutProps {
	onBack?: () => void;
}

type TabId = 'about' | 'license' | 'credits';

export default function MobileAbout({ onBack }: MobileAboutProps) {
	const { t } = useTranslation();
	const [activeTab, setActiveTab] = useState<TabId>('about');

	const tabs = [
		{ id: 'about' as TabId, label: t('InfoDialog.tabs.about') },
		{ id: 'license' as TabId, label: t('InfoDialog.tabs.license') },
		{ id: 'credits' as TabId, label: t('InfoDialog.tabs.credits') },
	];

	return (
		<div className="h-full flex flex-col pt-safe">
			<div className="p-6">
				<div className="flex items-center gap-3 mb-4">
					{onBack && (
						<IconButton
							variant="ghost"
							size="lg"
							onClick={onBack}
							className="h-10 w-10 p-0"
						>
							<ChevronLeft className="h-8 w-8" />
						</IconButton>
					)}
					<div className="flex-1">
						<h2 className="type-document-title">{t('InfoDialog.title')}</h2>
					</div>
				</div>
				<p className="text-sm text-muted-foreground">
					{t('InfoDialog.description')}
				</p>
			</div>

			{/* Tab Navigation */}
			<div className="px-6 pb-4">
				<div className="flex gap-2 border-b border-border">
					{tabs.map((tab) => (
						<button
							key={tab.id}
							onClick={() => setActiveTab(tab.id)}
							className={`px-4 py-3 text-base font-medium transition-colors relative ${
								activeTab === tab.id
									? 'text-primary'
									: 'text-muted-foreground'
							}`}
						>
							{tab.label}
							{activeTab === tab.id && (
								<div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary" />
							)}
						</button>
					))}
				</div>
			</div>

			{/* Tab Content */}
			<Scroller className="flex-1 min-h-0" viewportClassName="px-6 pb-6">
				{activeTab === 'about' && (
					<div className="prose prose-sm max-w-none dark:prose-invert">
						<MarkdownContent content={t('InfoDialog.content.about')} />
					</div>
				)}

				{activeTab === 'license' && (
					<div className="prose prose-sm max-w-none dark:prose-invert">
						<MarkdownContent content={t('InfoDialog.content.license')} />
						<a
							href="https://www.gnu.org/licenses/agpl-3.0.html"
							target="_blank"
							rel="license noopener noreferrer"
							className="inline-block my-4 text-sm underline"
						>
							GNU Affero General Public License v3.0
						</a>
						<p className="text-xs text-muted-foreground">{t('InfoDialog.license_credit')}</p>
					</div>
				)}

				{activeTab === 'credits' && (
					<div className="prose prose-sm max-w-none dark:prose-invert">
						<MarkdownContent content={t('InfoDialog.content.credits')} />

						<MarkdownContent content={t('InfoDialog.content.localization')} />
						<MarkdownContent content={buildLocalizationCreditsMarkdown()} />
					</div>
				)}
			</Scroller>
		</div>
	);
}
