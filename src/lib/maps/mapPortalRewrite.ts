// -- Local Imports --
import { parseLinkHref } from '@/lib/portals/linkTarget';
import { buildLinkHref } from '@/lib/portals/buildLinkToken';
import { collectNoteLinkHrefs } from '@/lib/notes/noteAssets';

/*
 * Rewrites `cotm://map/<nodeId>` portal targets to a tree's re-id'd node ids, for import/clone. A map is
 * addressed by its node id (node id === map id), so re-iding the tree breaks any within-tree "jump to that
 * area" link unless it follows its target to the new id. An id NOT in the tree's id map is an external/inbound
 * ref (into another tree or from elsewhere into this one); it is left untouched for the app-wide broken-portal
 * repair, matching the board's import policy. The `#fragment` (a POI id) rides through unchanged. Reuses the
 * portals grammar to parse/emit tokens - no second `cotm://` regex.
 */

/** Rewrites one map-portal href to the tree's new node id when it is within-tree; otherwise returns it as-is. */
export function rewriteMapHref(href: string, idMap: Map<string, string>): string {
   const target = parseLinkHref(href);
   if (target.kind !== 'entity' || target.entity !== 'map') return href;
   const newId = idMap.get(target.id);
   if (!newId) return href;
   return buildLinkHref({ kind: 'entity', entity: 'map', id: newId, ...(target.pin ? { pin: target.pin } : {}) });
}

/**
 * Rewrites every within-tree map-portal link inside a markdown `body`, leaving external targets (and every
 * non-map link) untouched. Enumerates the body's link hrefs through the canonical note-link scanner, then swaps
 * each full href string that resolves to a within-tree map node.
 */
export function rewriteMapBody(body: string, idMap: Map<string, string>): string {
   let out = body;
   for (const href of new Set(collectNoteLinkHrefs(body))) {
      const rewritten = rewriteMapHref(href, idMap);
      if (rewritten !== href) out = out.split(href).join(rewritten);
   }
   return out;
}
