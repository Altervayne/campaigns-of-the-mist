/*
 * The edits mounted fields hold before they reach a store: a debounced text, or a draft committed on blur.
 * Each field registers how to commit its own, so a save of everything can pick them up without a blur or an
 * unmount.
 */

const commits = new Set<() => void>();
/** The commits that write into another field's draft, so they run before the commit of that field. */
const leadingCommits = new Set<() => void>();

export interface BufferedEditOptions {
   /** The commit writes into another field's draft, so it must run before the others. */
   leading?: boolean;
}

/**
 * Registers a mounted field's commit and returns the removal. The commit must do nothing unless the user edited
 * the field since it last matched the store: a field that is only behind a change made elsewhere holds no edit.
 */
export function registerBufferedEdit(commit: () => void, { leading = false }: BufferedEditOptions = {}): () => void {
   const target = leading ? leadingCommits : commits;
   target.add(commit);
   return () => { target.delete(commit); };
}

/** The commits of every mounted field as of now, in the order to run them. */
export function listBufferedEdits(): (() => void)[] {
   return [...leadingCommits, ...commits];
}
