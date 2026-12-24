// -- Utils Imports --
import { hasItemFeature } from '@/features/itemFeature';
import { isDrawerItemType, unreadableEnvelope } from '@/lib/utils/importCompatibility';

// -- Type Imports --
import type { LinkEntity } from '@/lib/portals/linkTarget';
import type { DrawerItemContent, GeneralItemType, KeptFileContent } from '@/lib/types/drawer';

/*
 * Why this build cannot open something. Every surface that says so, or holds back an action, asks here.
 * Null means nothing rules it out.
 */

export type UnavailableReason = 'maps' | 'pdfs' | 'newer';

/** For a drawer item by its type: a feature this build lacks, or a type it does not know. */
export function itemUnavailableReason(type: GeneralItemType): UnavailableReason | null {
   if (!isDrawerItemType(type)) return 'newer';
   if (hasItemFeature(type)) return null;
   return type === 'MAP' ? 'maps' : 'pdfs';
}

/** For a file kept as is, by what its item says of it. A missing feature outranks a newer version. */
export function keptFileUnavailableReason({ sourceType, sourceVersion }: KeptFileContent): UnavailableReason | null {
   if ((sourceType === 'MAP' || sourceType === 'FULL_MAP') && !hasItemFeature('MAP')) return 'maps';
   if (sourceType === 'PDF' && !hasItemFeature('PDF')) return 'pdfs';
   return unreadableEnvelope({ fileType: sourceType, version: sourceVersion }, true) ? 'newer' : null;
}

/** For a stored row of any type, a kept file included. A kept row that lost its content has nothing to judge. */
export function recordUnavailableReason({ type, content }: { type: GeneralItemType; content: DrawerItemContent }): UnavailableReason | null {
   if (type !== 'KEPT_FILE') return itemUnavailableReason(type);
   return content ? keptFileUnavailableReason(content as KeptFileContent) : null;
}

/** For the target of a link to a tab. */
export function entityUnavailableReason(entity: LinkEntity): UnavailableReason | null {
   if (entity === 'map') return itemUnavailableReason('MAP');
   return entity === 'pdf' ? itemUnavailableReason('PDF') : null;
}
