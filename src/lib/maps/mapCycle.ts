// -- Local Imports --
import { collectSubtreeMapIds } from './mapCascade';
import { listRegions } from './mapRegionRepository';
import { listRootMaps } from './mapRepository';

/*
 * Cycle prevention for map links. The descent graph runs over two edge kinds: OWNED (`parentMapId`, walked by
 * `collectSubtreeMapIds`) and LINK (a region's `target.mapId`). A link may target only a ROOT, so the only way
 * to enter a tree from outside is a link at its root; therefore linking a candidate into the tree rooted at
 * `hostRootId` loops iff `hostRootId` is reachable from the candidate over owned + link edges. Pure reads over
 * the repositories - no store, no DOM - so it unit-tests against fake-indexeddb.
 */

/** Why a link candidate is rejected: it is the host's own root, or reaching it would loop back onto the host tree. */
export type LinkCandidateReason = 'self' | 'cycle';

/** A standalone root map offered to the link picker, flagged when linking it would loop (with the reason 3b shows). */
export interface LinkCandidate {
   mapId: string;
   name: string;
   invalid: boolean;
   reason?: LinkCandidateReason;
}

/**
 * Whether linking `candidateMapId` into the tree rooted at `hostRootId` would create a cycle. Walks owned-child
 * edges (the candidate's whole subtree) and link edges (each linked root, transitively) from the candidate;
 * true iff the host root is reached. Handles the trivial self-link. A `seen` set terminates the walk even on
 * already-corrupt data.
 */
export async function wouldLinkCycle(hostRootId: string, candidateMapId: string): Promise<boolean> {
   const seen = new Set<string>();
   const frontier = [candidateMapId];
   while (frontier.length > 0) {
      const rootId = frontier.pop()!;
      if (seen.has(rootId)) continue;
      seen.add(rootId);
      if (rootId === hostRootId) return true;
      // Every node reachable within this tree over owned edges, plus the root each of its link regions targets.
      const nodeIds = await collectSubtreeMapIds(rootId);
      for (const nodeId of nodeIds) {
         for (const region of await listRegions(nodeId)) {
            if (region.target.kind === 'link') frontier.push(region.target.mapId);
         }
      }
   }
   return false;
}

/**
 * Evaluates every standalone root map as a link candidate for the tree rooted at `hostRootId`, flagging the ones
 * that would loop so 3b can show them disabled-with-reason rather than pre-filtering them away. The host's own
 * root is `self`; any other root that reaches the host over owned + link edges is `cycle`.
 */
export async function evaluateLinkCandidates(hostRootId: string): Promise<LinkCandidate[]> {
   const roots = await listRootMaps();
   const candidates: LinkCandidate[] = [];
   for (const root of roots) {
      if (root.id === hostRootId) {
         candidates.push({ mapId: root.id, name: root.name, invalid: true, reason: 'self' });
      } else if (await wouldLinkCycle(hostRootId, root.id)) {
         candidates.push({ mapId: root.id, name: root.name, invalid: true, reason: 'cycle' });
      } else {
         candidates.push({ mapId: root.id, name: root.name, invalid: false });
      }
   }
   return candidates;
}
