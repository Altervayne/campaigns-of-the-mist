// -- Type Imports --
import type { TagRecord } from '@/lib/tags/tagRecords';

/*
 * Pure helpers for the tag apply UI (the picker's search + inline-create, the card's tag row). No React,
 * so they unit-test directly.
 */

/** Narrows the library to tags whose name or description contains every query token (case-insensitive). */
export function filterTags<T extends Pick<TagRecord, 'name' | 'description'>>(tags: T[], query: string): T[] {
   const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
   if (tokens.length === 0) return tags;
   return tags.filter((tag) => {
      const haystack = `${tag.name} ${tag.description ?? ''}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
   });
}

/** Whether to offer inline-create: a non-empty query no existing tag already answers by exact name (case-insensitive). */
export function canCreateTag(tags: Pick<TagRecord, 'name'>[], query: string): boolean {
   const trimmed = query.trim().toLowerCase();
   if (!trimmed) return false;
   return !tags.some((tag) => tag.name.trim().toLowerCase() === trimmed);
}

/** The card tag row is chrome only when it has something to show: any applied tag, or the editable add affordance. */
export function shouldRenderTagRow(editable: boolean, tagCount: number): boolean {
   return editable || tagCount > 0;
}
