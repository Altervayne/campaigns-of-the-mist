/*
 * The kinds of tab this version knows, those of a feature the build leaves out included. Kept apart from the
 * descriptors so the session can check a stored tab without loading them.
 */

const TAB_TYPES = ['character', 'board', 'note', 'pdf', 'map'] as const;

/** Which kind of document a tab holds. */
export type TabType = (typeof TAB_TYPES)[number];

/** The label key per kind for a tab with no name. */
export const UNTITLED_TAB_KEYS: Record<TabType, string> = {
   board: 'Tabs.untitledBoard',
   note: 'Common.untitledNote',
   character: 'Tabs.untitled',
   pdf: 'Tabs.untitledPdf',
   map: 'Tabs.untitledMap',
};

export function isTabType(value: unknown): value is TabType {
   return (TAB_TYPES as readonly unknown[]).includes(value);
}
