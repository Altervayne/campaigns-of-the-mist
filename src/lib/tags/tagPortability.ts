// -- Tag Data Layer Imports --
import { assignTag, createTag, findActiveTagByIdentity, getTagById, listAssignmentsForEntities } from './tagRepository';

// -- Type Imports --
import type { TaggableEntityType } from './tagRecords';
import type { ExportedTag, ExportedTagChannel } from '@/lib/utils/export-import';

/*
 * The tag analogue of the board's character/note embed rewire: a shared `.cotm` element carries the tag
 * DEFINITIONS it references plus the membership rows for the exported entities, keyed by the in-file ids.
 * On import the defs resolve by identity (re-link to a same-name library tag, else create) and the
 * memberships re-point onto the freshly-minted local entity ids. Pure data layer - no React, no store, no
 * toasts - so every export/import surface (drawer, board, map, folder) reuses it.
 */

/**
 * Reads the tag membership for `refs` and builds the portable channel: the referenced ACTIVE tag
 * definitions (keyed by their library id), the membership rows (in-file entity + tag ids), and the set of
 * tag image hashes to embed in the file's `assets` map. A soft-deleted or missing tag is skipped, and its
 * memberships drop with it so every assignment references a present definition. Returns `undefined` when
 * nothing active is applied (no channel to carry).
 */
export async function collectExportedTags(
   refs: Array<{ entityType: TaggableEntityType; entityId: string }>,
): Promise<{ channel: ExportedTagChannel; imageHashes: Set<string> } | undefined> {
   // Group the refs by kind so each `listAssignmentsForEntities` reads one index range.
   const idsByType = new Map<TaggableEntityType, string[]>();
   for (const ref of refs) {
      const ids = idsByType.get(ref.entityType) ?? [];
      ids.push(ref.entityId);
      idsByType.set(ref.entityType, ids);
   }

   const rawAssignments: ExportedTagChannel['assignments'] = [];
   const referencedTagIds = new Set<string>();
   for (const [entityType, entityIds] of idsByType) {
      const rows = await listAssignmentsForEntities(entityType, entityIds);
      for (const row of rows) {
         rawAssignments.push({ entityType: row.entityType, entityId: row.entityId, tagId: row.tagId });
         referencedTagIds.add(row.tagId);
      }
   }
   if (rawAssignments.length === 0) return undefined;

   // Load each referenced definition; a soft-deleted or missing tag never travels.
   const definitions: Record<string, ExportedTag> = {};
   const imageHashes = new Set<string>();
   for (const tagId of referencedTagIds) {
      const tag = await getTagById(tagId);
      if (!tag || tag.deletedAt !== null) continue;
      definitions[tagId] = {
         name: tag.name,
         icon: tag.icon,
         imageAssetHash: tag.imageAssetHash,
         description: tag.description,
         color: tag.color,
         display: tag.display,
      };
      if (tag.imageAssetHash) imageHashes.add(tag.imageAssetHash);
   }

   // Drop any membership whose definition was skipped, so the channel stays self-consistent.
   const assignments = rawAssignments.filter((assignment) => definitions[assignment.tagId]);
   if (assignments.length === 0) return undefined;

   return { channel: { definitions, assignments }, imageHashes };
}

/**
 * Re-applies an imported channel's tag membership onto the local copy. Each file definition resolves by
 * identity: a same-name active library tag is re-linked to (its appearance left untouched), else a fresh
 * tag is created from the definition. `remap` maps `"${entityType}:${oldEntityId}"` to the new local
 * entity id; a membership whose entity is absent from the remap is left dangling (never thrown on). A
 * single bad row logs and is skipped so it never blocks the rest of the import. A no-op on an absent
 * channel. Any tag image bytes rode the file's `assets` map and were re-stored before this runs.
 */
export async function applyImportedTags(channel: ExportedTagChannel | undefined, remap: Map<string, string>): Promise<void> {
   if (!channel) return;

   // Resolve each in-file tag id to a local library id (re-link or create).
   const localTagIdByFileId = new Map<string, string>();
   for (const [fileTagId, def] of Object.entries(channel.definitions)) {
      try {
         const existing = await findActiveTagByIdentity(def.name);
         if (existing) {
            localTagIdByFileId.set(fileTagId, existing.id);
         } else {
            const created = await createTag({
               name: def.name,
               icon: def.icon,
               imageAssetHash: def.imageAssetHash,
               description: def.description,
               color: def.color,
               display: def.display,
            });
            localTagIdByFileId.set(fileTagId, created.id);
         }
      } catch (error) {
         console.error(`Import: failed to resolve tag "${def.name}":`, error);
      }
   }

   // Re-point each membership onto the resolved tag and the remapped entity.
   for (const assignment of channel.assignments) {
      try {
         const localTagId = localTagIdByFileId.get(assignment.tagId);
         if (!localTagId) continue;
         const newEntityId = remap.get(`${assignment.entityType}:${assignment.entityId}`);
         if (!newEntityId) continue;
         await assignTag(assignment.entityType, newEntityId, localTagId);
      } catch (error) {
         console.error('Import: failed to re-apply a tag assignment:', error);
      }
   }
}
