/*
 * The kinds of tab this version knows. Kept apart from the descriptors so the session can check a stored tab
 * without loading them.
 */

const TAB_TYPES = ['character', 'board', 'note', 'pdf', 'map'] as const;

/** Which kind of document a tab holds. */
export type TabType = (typeof TAB_TYPES)[number];

export function isTabType(value: unknown): value is TabType {
   return (TAB_TYPES as readonly unknown[]).includes(value);
}
