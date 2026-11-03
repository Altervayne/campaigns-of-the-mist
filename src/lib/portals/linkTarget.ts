/*
 * The Portals link substrate: a PURE classify + resolve, with no store, DOM, or repository imports so it is
 * fully unit-testable and reusable. A note-body link is ordinary markdown (`[text](href)`); `parseLinkHref`
 * classifies the `href` into a {@link LinkTarget}, and `resolveLinkAction` turns a target + its render host into
 * a {@link LinkAction} the imperative dispatch executes. The context-dependence lives here: a tabless ELEMENT
 * link means "spawn beside" on a board tile but "reveal in drawer" in a standalone tab.
 *
 * Token grammar (see `docs/note-links-study.md`):
 *   - Same-note section:  `#<slug>`
 *   - Entity (owns a tab): `cotm://note|board|character|pdf|map/<entityId>`
 *   - Pdf page:            `cotm://pdf/<pdfId>#<page>` (a bare `cotm://pdf/<id>` opens at page 1)
 *   - Map node + POI:      `cotm://map/<nodeId>#<pinId>` (id is a tree NODE; a bare link opens the node, no reveal)
 *   - Tabless element:     `cotm://<type>/<drawerItemId>` (any other `cotm://` type, e.g. `item`)
 *   - External:            `http(s)://...`
 * Id-kind rule: entity links carry an ENTITY id; element links carry a DRAWER ITEM id - the `type` segment
 * decides, so the resolver never mis-opens one for the other. The trailing `#fragment` is dropped for every
 * entity EXCEPT `pdf` (reads it back as the 1-based page) and `map` (reads it back as the string POI id).
 */

/**
 * The render host that owns the clicked link, stamped by the rendering component (never stored on the note).
 * `noteId` is OPTIONAL on BOTH variants: a note tile / a note tab stamps it, but a board PORTAL (which wraps no
 * note) and a Navigator jump (which is not on a note at all) omit it - no host-dependent branch reads `noteId`
 * (the element -> spawn-on-board branch needs `boardId`/`itemId`), so one `resolveLinkAction` serves every surface.
 */
export type NoteHostContext =
   | { kind: 'tab'; noteId?: string }
   | { kind: 'board-embed'; boardId: string; itemId: string; noteId?: string };

/** A linkable entity kind (owns a tab). `map` addresses a tree NODE, not the tab's root. */
export type LinkEntity = 'note' | 'board' | 'character' | 'pdf' | 'map';

/** The classified destination of a note-body link. `page` is pdf-only; `pin` is map-only (a string POI id). */
export type LinkTarget =
   | { kind: 'section'; slug: string }
   | { kind: 'entity'; entity: LinkEntity; id: string; page?: number; pin?: string }
   | { kind: 'element'; drawerItemId: string }
   | { kind: 'external'; href: string }
   | { kind: 'unknown'; href: string };

/** How a link was activated: the Alt modifier and the clicked element's viewport rect, when the surface knows them. */
export interface LinkActivationOrigin {
   altKey?: boolean;
   anchor?: DOMRect | null;
}

/** Host-independent switches for {@link resolveLinkAction}. */
export interface LinkResolveOptions {
   /** An element link in a tab host opens an element window instead of revealing in the drawer. */
   elementInWindow?: boolean;
}

/** The action a link resolves to, given its host. */
export type LinkAction =
   | { type: 'scroll-section'; slug: string }
   | { type: 'open-tab'; entity: LinkEntity; id: string; page?: number; pin?: string }
   | { type: 'spawn-on-board'; drawerItemId: string; host: Extract<NoteHostContext, { kind: 'board-embed' }> }
   | { type: 'open-element-window'; drawerItemId: string }
   | { type: 'reveal-in-drawer'; drawerItemId: string }
   | { type: 'open-external'; href: string }
   | { type: 'noop' };

/** The `cotm://` scheme prefix and the entity type segments that own a tab. */
const COTM_PREFIX = 'cotm://';
const ENTITY_TYPES = new Set<LinkEntity>(['note', 'board', 'character', 'pdf', 'map']);

/**
 * Classifies a link `href` into a {@link LinkTarget}. Unrecognised shapes fall to `unknown` (a graceful no-op
 * downstream). A `cotm://note/<id>#<slug>` cross-note-section grammar is allowed but its fragment is DROPPED in
 * this phase (opens the note tab; cross-note-section scroll is a later phase).
 */
export function parseLinkHref(href: string): LinkTarget {
   if (href.startsWith('#')) return { kind: 'section', slug: decodeFragment(href.slice(1)) };
   if (/^https?:\/\//i.test(href)) return { kind: 'external', href };

   if (href.startsWith(COTM_PREFIX)) {
      const rest = href.slice(COTM_PREFIX.length);
      const slash = rest.indexOf('/');
      if (slash > 0) {
         const type = rest.slice(0, slash);
         // Split off the trailing `#fragment`: dropped for a note/board/character entity (deferred cross-note
         // section), but read back as the page for a pdf.
         const idPart = rest.slice(slash + 1);
         const hash = idPart.indexOf('#');
         const id = hash >= 0 ? idPart.slice(0, hash) : idPart;
         const frag = hash >= 0 ? idPart.slice(hash + 1) : '';
         if (id) {
            if (ENTITY_TYPES.has(type as LinkEntity)) {
               const entity = type as LinkEntity;
               if (entity === 'pdf') return { kind: 'entity', entity, id, page: parsePage(frag) };
               // A map node's `#fragment` is a POI id (a non-empty string), not a page number.
               if (entity === 'map') return { kind: 'entity', entity, id, ...(frag ? { pin: frag } : {}) };
               return { kind: 'entity', entity, id };
            }
            return { kind: 'element', drawerItemId: id };
         }
      }
   }
   return { kind: 'unknown', href };
}

/**
 * Resolves a {@link LinkTarget} to the {@link LinkAction} its host should run. Only the ELEMENT branch is
 * host-dependent: on a board tile it spawns the element beside the note; in a standalone tab it opens an
 * element window when `options.elementInWindow` is set, else reveals the item in the drawer. Everything else
 * resolves the same in every host.
 */
export function resolveLinkAction(target: LinkTarget, host: NoteHostContext, options: LinkResolveOptions = {}): LinkAction {
   switch (target.kind) {
      case 'section':
         return { type: 'scroll-section', slug: target.slug };
      case 'entity':
         return { type: 'open-tab', entity: target.entity, id: target.id, page: target.page, pin: target.pin };
      case 'element':
         if (host.kind === 'board-embed') return { type: 'spawn-on-board', drawerItemId: target.drawerItemId, host };
         return options.elementInWindow
            ? { type: 'open-element-window', drawerItemId: target.drawerItemId }
            : { type: 'reveal-in-drawer', drawerItemId: target.drawerItemId };
      case 'external':
         return { type: 'open-external', href: target.href };
      case 'unknown':
         return { type: 'noop' };
   }
}

/** Parses a pdf link's `#fragment` as a 1-based page, or `undefined` for a bare/invalid fragment (opens at page 1). */
function parsePage(frag: string): number | undefined {
   const page = Number.parseInt(frag, 10);
   return Number.isInteger(page) && page >= 1 ? page : undefined;
}

/** Decodes a `#`-fragment slug, tolerating a non-encoded value (a malformed escape falls back to the raw text). */
function decodeFragment(slug: string): string {
   try {
      return decodeURIComponent(slug);
   } catch {
      return slug;
   }
}
