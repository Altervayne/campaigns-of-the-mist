/*
 * The tag FILTER substrate: a PURE predicate + set algebra, with no store, DOM, repository, or React
 * imports so it is fully unit-testable and shared by both consumers. A filter is two lanes plus a mode:
 * `include` (tags a candidate must carry, `any` = at least one / `all` = every one) and `exclude` (tags
 * that disqualify it). Exclude always wins over include.
 *
 * Two evaluation paths, one meaning:
 *   - {@link matchesTagFilter} tests a single candidate's tag set in memory (Maps runs it over each
 *     location's tags; the drawer can reuse it on a loaded row).
 *   - {@link resolveTaggedCandidates} turns the filter into id sets from precomputed per-tag membership,
 *     for the DB path: the caller intersects `include` (or the full id set) and subtracts `exclude`.
 */

/** A two-lane tag filter. `mode` applies only to `include`; `exclude` is always a union. */
export interface TagFilter {
   /** Tags a candidate must carry, per `mode`. */
   include: string[];
   /** How `include` combines: `any` = at least one present, `all` = every one present. */
   mode: 'any' | 'all';
   /** Tags whose presence disqualifies a candidate (union; wins over `include`). */
   exclude: string[];
}

/** An inert filter: no lanes set, `any` mode. */
export function emptyTagFilter(): TagFilter {
   return { include: [], mode: 'any', exclude: [] };
}

/** Whether the filter narrows anything (either lane populated). A mode alone does not make it active. */
export function isTagFilterActive(filter: TagFilter): boolean {
   return filter.include.length > 0 || filter.exclude.length > 0;
}

/** Adds or removes `id` in `list` (add appends, keeping declared order). */
function toggleMember(list: string[], id: string): string[] {
   return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

/** Toggles `id` in the include lane, dropping it from exclude so a tag is never both required and forbidden. */
export function withIncludeToggled(filter: TagFilter, id: string): TagFilter {
   return {
      ...filter,
      include: toggleMember(filter.include, id),
      exclude: filter.exclude.filter((entry) => entry !== id),
   };
}

/** Toggles `id` in the exclude lane, dropping it from include so a tag is never both required and forbidden. */
export function withExcludeToggled(filter: TagFilter, id: string): TagFilter {
   return {
      ...filter,
      exclude: toggleMember(filter.exclude, id),
      include: filter.include.filter((entry) => entry !== id),
   };
}

/** Sets how the include lane combines (`any`/`all`). */
export function withMode(filter: TagFilter, mode: TagFilter['mode']): TagFilter {
   return { ...filter, mode };
}

/**
 * Whether a candidate carrying `entityTags` passes `filter`: no excluded tag is present AND (no include
 * lane, or per `mode` some/every included tag is present). An inactive filter passes everything.
 */
export function matchesTagFilter(entityTags: Iterable<string>, filter: TagFilter): boolean {
   const present = entityTags instanceof Set ? entityTags : new Set(entityTags);
   for (const id of filter.exclude) {
      if (present.has(id)) return false;
   }
   if (filter.include.length === 0) return true;
   return filter.mode === 'all'
      ? filter.include.every((id) => present.has(id))
      : filter.include.some((id) => present.has(id));
}

/** The resolved candidate id sets for the DB path. */
export interface ResolvedTaggedCandidates {
   /** Ids satisfying the include lane, or `null` when there is no include lane (the caller uses all ids). */
   include: Set<string> | null;
   /** Ids to subtract (the union of the excluded tags' members). */
   exclude: Set<string>;
}

/**
 * Resolves `filter` against `membersByTag` (each tag id to the set of entity ids carrying it) into id sets.
 * `include` is `null` with no include tags, else the union (`any`) or intersection (`all`) of the included
 * tags' member sets; `exclude` is the union of the excluded tags' member sets. A tag missing from the map
 * contributes the empty set, so an `all` intersection with an unknown tag yields no candidates.
 */
export function resolveTaggedCandidates(
   filter: TagFilter,
   membersByTag: Map<string, Set<string>>,
): ResolvedTaggedCandidates {
   const members = (id: string): ReadonlySet<string> => membersByTag.get(id) ?? EMPTY_SET;

   let include: Set<string> | null = null;
   if (filter.include.length > 0) {
      include = filter.mode === 'all'
         ? intersectAll(filter.include.map(members))
         : unionAll(filter.include.map(members));
   }

   return { include, exclude: unionAll(filter.exclude.map(members)) };
}

/** Shared empty set for missing tags; never mutated (the union/intersection helpers copy before writing). */
const EMPTY_SET: ReadonlySet<string> = new Set<string>();

/** Union of every set (empty when given none). */
function unionAll(sets: ReadonlySet<string>[]): Set<string> {
   const result = new Set<string>();
   for (const set of sets) {
      for (const id of set) result.add(id);
   }
   return result;
}

/** Intersection of every set (empty when given none, or when any set is empty). */
function intersectAll(sets: ReadonlySet<string>[]): Set<string> {
   if (sets.length === 0) return new Set<string>();
   // Start from the smallest set so the membership scan stays cheap.
   const ordered = [...sets].sort((a, b) => a.size - b.size);
   const result = new Set<string>(ordered[0]);
   for (let i = 1; i < ordered.length; i += 1) {
      for (const id of result) {
         if (!ordered[i].has(id)) result.delete(id);
      }
   }
   return result;
}
