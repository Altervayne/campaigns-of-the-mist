// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Basic UI Imports --
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Scroller } from '@/components/ui/Scroller';

// -- Component Imports --
import { TagPreviewHeader } from '@/components/organisms/dialogs/settings/tags/TagPreviewHeader';
import { TagEditorSection } from '@/components/organisms/dialogs/settings/tags/TagEditorSection';
import { TagAppearanceField } from '@/components/organisms/dialogs/settings/tags/TagAppearanceField';
import { TagDisplayField } from '@/components/organisms/dialogs/settings/tags/TagDisplayField';
import { MobileTagMembersSection } from '@/components/mobile/menu/MobileTagMembersSection';

// -- Icon Imports --
import { ChevronLeft } from 'lucide-react';

// -- Hook / Store Imports --
import { useCommitOnUnmount } from '@/hooks/useCommitOnUnmount';
import { useActiveTags } from '@/hooks/tags/useActiveTags';
import { useTagActions } from '@/lib/stores/tagsStore';

/*
 * The mobile tag editor: one full-height subscreen editing a single tag's definition. Reuses the desktop field
 * components (preview header, appearance, display) inside a touch shell, and a mobile members section (remove
 * is always visible, not hover-gated). Edits commit immediately through the store - icon / image / color /
 * display at once, the two text buffers on blur and on unmount (leaving fires no blur). Keyed by tag id
 * upstream, so it re-mounts per tag and never carries a stale buffer across a switch.
 */
interface MobileTagEditorProps {
	tagId: string | null;
	onBack?: () => void;
}

export default function MobileTagEditor({ tagId, onBack }: MobileTagEditorProps) {
	const { t } = useTranslation();
	const tags = useActiveTags();
	const { update } = useTagActions();
	const tag = tags.find((entry) => entry.id === tagId) ?? null;

	const [name, setName] = useState(tag?.name ?? '');
	const [description, setDescription] = useState(tag?.description ?? '');

	// Commit a trimmed, changed name; an empty name reverts to the stored one rather than saving blank.
	const commitName = () => {
		if (!tag) return;
		const trimmed = name.trim();
		if (trimmed && trimmed !== tag.name) update(tag.id, { name: trimmed });
		else if (!trimmed) setName(tag.name);
	};
	const commitDescription = () => {
		if (tag && description !== tag.description) update(tag.id, { description });
	};
	useCommitOnUnmount(commitName);
	useCommitOnUnmount(commitDescription);

	// Reached only after the list opens the editor on a live tag, so this is defensive: back out if it is gone
	// (deleted elsewhere, or a history restore with no selection).
	if (!tag) {
		return (
			<div className="h-full flex flex-col items-center justify-center gap-4 p-6 pt-[calc(1.5rem+env(safe-area-inset-top))]">
				<p className="text-center text-muted-foreground">{t('SettingsDialog.tags.empty')}</p>
				<Button variant="outline" onClick={onBack} className="cursor-pointer">{t('Common.back')}</Button>
			</div>
		);
	}

	// The preview mirrors the live name buffer; every other field commits immediately, so `tag` is current.
	const previewTag = { ...tag, name: name.trim() || tag.name };

	return (
		<div className="h-full flex flex-col">
			{/* Sticky header: back + tag name. Edits commit live, so there is no Save. */}
			<div className="shrink-0 border-b border-border bg-background pt-safe">
				<div className="flex items-center gap-2 px-4 py-2">
					<IconButton variant="ghost" size="lg" onClick={onBack} className="h-10 w-10 p-0">
						<ChevronLeft className="h-8 w-8" />
					</IconButton>
					<span className="min-w-0 flex-1 truncate type-document-title">{previewTag.name}</span>
				</div>
			</div>

			<Scroller className="flex-1 min-h-0" viewportClassName="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
				<div className="flex flex-col gap-4">
					<TagPreviewHeader tag={previewTag} />

					{/* Identity: the tag's name and its when-to-use guidance. */}
					<TagEditorSection title={t('SettingsDialog.tags.identity')}>
						<label className="flex flex-col gap-1.5">
							<span className="text-xs font-medium text-muted-foreground">{t('Common.name')}</span>
							<Input
								value={name}
								placeholder={t('SettingsDialog.tags.namePlaceholder')}
								onChange={(event) => setName(event.target.value)}
								onBlur={commitName}
								onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
							/>
						</label>

						<label className="flex flex-col gap-1.5">
							<span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.descriptionLabel')}</span>
							<Textarea
								value={description}
								placeholder={t('SettingsDialog.tags.descriptionPlaceholder')}
								onChange={(event) => setDescription(event.target.value)}
								onBlur={commitDescription}
								rows={3}
								className="resize-none"
							/>
						</label>
					</TagEditorSection>

					{/* Appearance: the merged icon/image mark and the accent color. */}
					<TagAppearanceField tag={tag} onChange={(changes) => update(tag.id, changes)} />

					{/* Behavior: how the tag shows on an element, picked from live previews. */}
					<TagEditorSection title={t('SettingsDialog.tags.behavior')}>
						<div className="flex flex-col gap-1.5">
							<span className="text-xs font-medium text-muted-foreground">{t('SettingsDialog.tags.display')}</span>
							<TagDisplayField tag={tag} onChange={(display) => update(tag.id, { display })} />
						</div>
					</TagEditorSection>

					{/* Members: the drawer items carrying this tag, editable from the tag's side. */}
					<TagEditorSection>
						<MobileTagMembersSection tagId={tag.id} />
					</TagEditorSection>
				</div>
			</Scroller>
		</div>
	);
}
