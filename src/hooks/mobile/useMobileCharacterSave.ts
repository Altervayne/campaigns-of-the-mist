// -- React Imports --
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import toast from 'react-hot-toast';
import cuid from 'cuid';

// -- Utils Imports --
import { getDrawerItemDisplayPath } from '@/lib/drawer/drawerItemPath';
import { getActiveCharacterStore } from '@/lib/character/characterStoreRegistry';
import { saveCharacterToLinkedDrawerItem } from '@/lib/character/characterRepository';
import { forkCharacterToDrawerItem } from '@/lib/saveAs/forkToDrawer';
import { drawerItemExists } from '@/lib/save/deriveUnsavedFlag';

// -- Store Imports --
import { useDrawerActions, useDrawerStore } from '@/lib/stores/drawerStore';

// -- Type Imports --
import type { TFunction } from 'i18next';
import type { CharacterStore } from '@/lib/stores/characterStore';
import type { Character } from '@/lib/types/character';
import type { DrawerState } from '@/lib/stores/drawerStore';

/*
 * Mobile character Save / Save-As to the drawer, the character counterpart of `useMobileNoteSave`: it names
 * through the mobile sheet and adds the drawer item directly, since the desktop naming window is never mounted
 * on mobile. The character is linked and marked clean only once its item exists, so a cancelled or failed save
 * leaves it exactly as unsaved as it was.
 *
 * The branch logic sits in standalone functions so it is testable without React; the hook owns the name sheet.
 */

interface CharacterSaveContext {
   store: CharacterStore | null;
   addItem: DrawerState['actions']['addItem'];
   reloadCurrentFolder: () => Promise<void>;
   currentFolderId: string | null;
   t: TFunction;
}

/** Toasts where the character was saved. */
async function toastSaved(ctx: CharacterSaveContext, drawerItemId: string): Promise<void> {
   const itemPath = await getDrawerItemDisplayPath(drawerItemId);
   toast.success(`${ctx.t('Notifications.character.saved')} ${itemPath}`);
}

/** First-save / dangling-link path: adds the item, then links the character to it, keeping the character's id. */
async function firstSaveCharacter(ctx: CharacterSaveContext, store: CharacterStore, character: Character, newItemId: string, name: string): Promise<void> {
   await ctx.addItem(name, character.game, 'FULL_CHARACTER_SHEET', { ...character, drawerItemId: newItemId }, ctx.currentFolderId ?? undefined, newItemId);

   const { character: current, actions } = store.getState();
   if (!current) return;
   actions.loadCharacter(current, newItemId);
   // The change subscription dirties the relinked character. It is clean unless an edit landed during the save.
   actions.setHasUnsavedChanges(current !== character);
}

/**
 * Saves the active character to its linked drawer item. `needs-name` means it has no item to save to (never saved,
 * or the item was deleted), so the caller asks for a name.
 */
export async function saveCharacter(ctx: CharacterSaveContext): Promise<'saved' | 'needs-name' | 'failed'> {
   const character = ctx.store?.getState().character;
   if (!ctx.store || !character) return 'failed';
   if (!character.drawerItemId) return 'needs-name';

   const { setHasUnsavedChanges } = ctx.store.getState().actions;
   try {
      const { linkedItemUpdated } = await saveCharacterToLinkedDrawerItem(character);
      if (!linkedItemUpdated) {
         setHasUnsavedChanges(true);
         return 'needs-name';
      }
      if (ctx.store.getState().character === character) setHasUnsavedChanges(false);
      await ctx.reloadCurrentFolder();
      await toastSaved(ctx, character.drawerItemId);
      return 'saved';
   } catch {
      toast.error(ctx.t('Notifications.drawer.actionFailed'));
      return 'failed';
   }
}

/**
 * Saves the active character under `name` as a new drawer item. A character whose saved item exists FORKS to a fresh
 * identity the tab adopts, leaving the original item alone. A never-saved or dangling one keeps its id: a fork would
 * drop the only record that references to it can resolve. Returns whether the item was created.
 */
export async function saveCharacterAs(ctx: CharacterSaveContext, name: string): Promise<boolean> {
   const character = ctx.store?.getState().character;
   if (!ctx.store || !character) return false;
   const newItemId = cuid();

   try {
      if (character.drawerItemId && (await drawerItemExists(character.drawerItemId))) {
         await forkCharacterToDrawerItem(newItemId, (forked) =>
            ctx.addItem(name, forked.game, 'FULL_CHARACTER_SHEET', forked, ctx.currentFolderId ?? undefined, newItemId),
         );
      } else {
         await firstSaveCharacter(ctx, ctx.store, character, newItemId, name);
      }
      await toastSaved(ctx, newItemId);
      return true;
   } catch {
      toast.error(ctx.t('Notifications.drawer.actionFailed'));
      return false;
   }
}

/**
 * Owns the mobile character Save / Save-As flow and the name-sheet state. `save` takes an optional `onSaved`, run
 * once the character is really saved, including after the name sheet; cancelling the sheet drops it.
 */
export function useMobileCharacterSave() {
   const { t } = useTranslation();
   const { addItem, reloadCurrentFolder } = useDrawerActions();
   const currentFolderId = useDrawerStore((state) => state.currentFolderId);

   const [isNameSheetOpen, setIsNameSheetOpen] = useState(false);
   const [nameSheetDefault, setNameSheetDefault] = useState('');
   const pendingOnSaved = useRef<(() => void) | null>(null);

   const buildContext = (): CharacterSaveContext => ({ store: getActiveCharacterStore(), addItem, reloadCurrentFolder, currentFolderId, t });

   /** Runs `onSaved` unless an edit landed during the save. */
   const finishSave = (onSaved: (() => void) | null | undefined) => {
      if (!getActiveCharacterStore()?.getState().hasUnsavedChanges) onSaved?.();
   };

   const openNameSheet = (onSaved: (() => void) | null) => {
      pendingOnSaved.current = onSaved;
      setNameSheetDefault(getActiveCharacterStore()?.getState().character?.name ?? '');
      setIsNameSheetOpen(true);
   };

   const closeNameSheet = () => {
      pendingOnSaved.current = null;
      setIsNameSheetOpen(false);
   };

   const save = async (onSaved?: () => void) => {
      const outcome = await saveCharacter(buildContext());
      if (outcome === 'needs-name') openNameSheet(onSaved ?? null);
      else if (outcome === 'saved') finishSave(onSaved);
   };

   const confirmName = async (name: string) => {
      // The sheet closes itself right after confirming, which clears the ref.
      const onSaved = pendingOnSaved.current;
      if (await saveCharacterAs(buildContext(), name)) finishSave(onSaved);
   };

   return { save, openSaveAs: () => openNameSheet(null), confirmName, isNameSheetOpen, closeNameSheet, nameSheetDefault };
}
