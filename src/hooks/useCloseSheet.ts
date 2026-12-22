// -- React Imports --
import { useState } from 'react';

// -- Store Imports --
import { useCharacterStore } from '@/lib/stores/characterStore';
import { useTabManagerActions } from '@/lib/character/tabManagerStore';

// -- Utils Imports --
import { hasUnsavedWork } from '@/lib/save/hasUnsavedWork';

/** Which confirm the sheet shows, chosen by the character's dirty + linked state. */
export type CloseSheetVariant = 'clean' | 'dirty-linked' | 'dirty-unlinked';

/*
 * Close Sheet: leaves the sheet for the menu, DISCARDING the live character (its tab and working row are
 * pruned). On mobile there is no tab UI to reach the working record, so edits made since the last drawer
 * save are lost on close and a never-saved character is lost entirely. The confirm is dirty/link-aware so it
 * never closes over unsaved work silently:
 *  - clean            -> a light confirm; the working record already matches the drawer copy, nothing is lost.
 *  - dirty + linked   -> Save & Close (save the linked copy, THEN close) or Close Without Saving.
 *  - dirty + unlinked -> a never-saved character; Save to Drawer asks for a name, saves, and keeps the sheet
 *                        open, or Close Without Saving loses it.
 * Only `close` / `saveAndClose` reach the store teardown, and only after any save has resolved. `saveCharacter`
 * is the sheet's shared save, which runs its callback once the character is really saved.
 */
export function useCloseSheet(saveCharacter: (onSaved?: () => void) => Promise<void>) {
	const { mobileCloseSheet } = useTabManagerActions();
	const character = useCharacterStore((state) => state.character);
	const hasUnsavedChanges = useCharacterStore((state) => state.hasUnsavedChanges);
	const [pendingClose, setPendingClose] = useState(false);

	const variant: CloseSheetVariant = !hasUnsavedChanges
		? 'clean'
		: character?.drawerItemId
			? 'dirty-linked'
			: 'dirty-unlinked';

	const requestClose = async () => {
		// Raises the unsaved flag when the linked drawer item is gone, so the confirm never claims a save.
		if (character) await hasUnsavedWork({ id: character.id, type: 'character' });
		setPendingClose(true);
	};
	const cancelClose = () => setPendingClose(false);

	// Discard-and-prune: the clean confirm and both "Close Without Saving" buttons. Drops the working row
	// and prunes the tab; safe for the clean case (nothing unsaved), a deliberate loss for the dirty ones.
	const close = () => {
		setPendingClose(false);
		mobileCloseSheet();
	};

	// Dirty + linked: the teardown waits for the save, so the working row is never dropped before it lands. A
	// deleted drawer copy asks for a name first; cancelling or failing keeps the sheet open.
	const saveAndClose = async () => {
		setPendingClose(false);
		await saveCharacter(mobileCloseSheet);
	};

	// Dirty + unlinked: names and saves the character, and leaves the sheet live.
	const saveToDrawer = () => {
		setPendingClose(false);
		void saveCharacter();
	};

	return { pendingClose, variant, requestClose, cancelClose, close, saveAndClose, saveToDrawer };
}
