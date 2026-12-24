// -- Store and Registry Imports --
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { getWorkspaceKind } from '@/lib/workspaceKind/registry';
import { entityUnavailableReason } from '@/lib/drawer/unavailableReason';

// -- Type Imports --
import type { useTabManagerActions } from '@/lib/character/tabManagerStore';
import type { StoredCopy } from '@/lib/workspaceKind/workspaceKind';
import type { LinkEntity } from './linkTarget';
import type { UnavailableReason } from '@/lib/drawer/unavailableReason';

/*
 * The Portals entity open-or-create-tab service: resolves an entity link's id to its aggregate and opens (or
 * focuses) its tab, composing the EXISTING tab-manager + repository services. It is the ONE place the id ->
 * aggregate resolve + the uniform dead-target handling lives, so every entity branch no-ops with a toast
 * rather than crashing on a deleted target. Store-coupled by design (it IS the wiring layer); the pure
 * classify/resolve is `linkTarget.ts` and the thin dispatch is `runLinkAction.ts`.
 */

/** Dependencies the entity open needs: the tab actions, and a dead-target notifier (a toast). */
export interface OpenEntityDeps {
   actions: ReturnType<typeof useTabManagerActions>;
   /**
    * Called when nothing opens: the target id resolves to nothing (deleted / never saved), or, with a `reason`,
    * this build cannot open that kind at all. The caller shows a toast.
    */
   onMissing: (reason?: UnavailableReason) => void;
   /**
    * Called ONCE on a SUCCESS path (a tab actually opened or was focused), NEVER on a dead target. The portal
    * trail records an edge here; a note internal link can opt in the same way. Optional: existing callers omit it.
    */
   onNavigated?: () => void;
}

/** Whether tab `id` is open. */
const isTabOpen = (id: string): boolean => useTabManagerStore.getState().openTabs.some((tab) => tab.id === id);

/**
 * Opens (or focuses) the tab for entity `id`. A registered kind focuses its open tab or reopens its stored
 * copy, and a pdf then jumps to `page` when one is given; a map opens the tree's root tab then jumps to node
 * `id` and reveals `pin`. A dead target on any branch, or a kind this build does not have, calls `onMissing` and
 * no-ops, the latter with its reason. `page` is honored only by a pdf, `pin` only by the map branch (a bare link just opens the target).
 */
export async function openEntityTab(entity: LinkEntity, id: string, deps: OpenEntityDeps, page?: number, pin?: string): Promise<void> {
   const reason = entityUnavailableReason(entity);
   if (reason) return deps.onMissing(reason);
   const kind = getWorkspaceKind(entity);
   if (!kind) return deps.onMissing();

   if (kind.openLink) return kind.openLink(id, pin, deps);

   // An open tab is focused without a lookup, so its edits are never re-imported over.
   let stored: StoredCopy | null = null;
   if (!isTabOpen(id)) {
      stored = await kind.findStored(id);
      if (!stored) return deps.onMissing();
   }

   // The tab can open while the copy is looked up.
   if (stored && !isTabOpen(id)) {
      const opening = stored.reopen(deps.actions);
      if (kind.linkTrail === 'afterOpen') await opening;
   } else {
      deps.actions.setActiveTab(id);
   }

   // A page link jumps the now-active reader; a bare link leaves it where it is.
   if (page) kind.showPage?.(page);
   deps.onNavigated?.();
}
