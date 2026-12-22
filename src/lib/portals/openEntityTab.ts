// -- Repository Imports --
import { getPdfItemIdMap, getItem } from '@/lib/drawer/drawerRepository';
import { getPdf, importPdf } from '@/lib/pdf/pdfRepository';
import { getActivePdfStore } from '@/lib/pdf/pdfStoreRegistry';
import { openMapTarget } from '@/lib/maps/openMapTarget';
import { useTabManagerStore } from '@/lib/character/tabManagerStore';
import { resolveWorkspaceKind } from '@/lib/workspaceKind/registry';

// -- Type Imports --
import type { useTabManagerActions } from '@/lib/character/tabManagerStore';
import type { LinkEntity } from './linkTarget';
import type { PdfDocument } from '@/lib/types/pdf';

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
   /** Called when the target id resolves to nothing (deleted / never saved) - the caller shows a toast. */
   onMissing: () => void;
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
 * copy; a pdf focuses-or-imports then jumps to `page` when one is given; a map opens the tree's root tab then
 * jumps to node `id` and reveals `pin`. A dead target on any branch calls `onMissing` and no-ops. `page` is
 * honored only by the pdf branch, `pin` only by the map branch (a bare link just opens the target).
 */
export async function openEntityTab(entity: LinkEntity, id: string, deps: OpenEntityDeps, page?: number, pin?: string): Promise<void> {
   if (entity === 'map') {
      // A map `id` is a tree NODE, not the tab key; the map open resolves the root, focuses its tab, then jumps.
      await openMapTarget(id, pin, deps);
      return;
   }

   const kind = resolveWorkspaceKind(entity);
   if (kind) {
      // Already open: focus it, so its unsaved edits are never re-imported over.
      if (!isTabOpen(id)) {
         const stored = await kind.findStored(id);
         if (!stored) return deps.onMissing();
         // The tab can open while the copy is looked up.
         if (!isTabOpen(id)) {
            const opening = stored.reopen(deps.actions);
            if (kind.linkTrail === 'afterOpen') await opening;
            deps.onNavigated?.();
            return;
         }
      }
      deps.actions.setActiveTab(id);
      deps.onNavigated?.();
      return;
   }

   if (entity === 'pdf') {
      // Working row present (open, or previously opened): `openPdfTab` focuses-or-hydrates by id.
      if (await getPdf(id)) {
         await deps.actions.openPdfTab(id);
      } else {
         // Saved-but-closed: the durable copy lives as the PDF drawer item; import it into the working table
         // (like the drawer's own open path), then open it.
         const drawerItemId = (await getPdfItemIdMap()).get(id);
         const item = drawerItemId ? await getItem(drawerItemId) : undefined;
         if (!item) return deps.onMissing();
         await importPdf(item.content as PdfDocument, drawerItemId ?? null);
         await deps.actions.openPdfTab(id);
      }
      // A page link jumps the now-active reader (works whether it just opened or was already open); a bare link
      // leaves it at page 1.
      if (page) getActivePdfStore()?.getState().actions.requestPage(page);
      deps.onNavigated?.();
      return;
   }
}
