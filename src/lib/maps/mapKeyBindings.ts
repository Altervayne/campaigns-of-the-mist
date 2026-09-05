// -- Type Imports --
import type { MapTool, MeasureKind, RegionKind } from '@/lib/stores/mapStore';

// -- Store Imports --
import { MEASURE_KIND_ORDER, REGION_KIND_ORDER } from '@/lib/stores/mapStore';

/**
 * A single-key map shortcut: arm a tool (or the assemble action), or fit the view. `authoring` bindings are
 * inert in the locked View mode, leaving only Select and Fit live.
 */
export interface MapKeyBinding {
   /** The tool to arm, or `fit` for the fit-to-view request. */
   action: MapTool | 'fit';
   /** Gated behind Edit mode (the authoring tools). Select + Fit stay live in View. */
   authoring: boolean;
}

/** Unmodified single-key shortcuts to their tool/action, keyed by lowercased key. */
export const MAP_KEY_BINDINGS: Record<string, MapKeyBinding> = {
   v: { action: 'select', authoring: false },
   f: { action: 'fit', authoring: false },
   p: { action: 'poi', authoring: true },
   q: { action: 'quick', authoring: true },
   r: { action: 'region', authoring: true },
   t: { action: 'path', authoring: true },
   m: { action: 'measure', authoring: true },
   c: { action: 'calibrate', authoring: true },
   a: { action: 'assemble', authoring: true },
};

/** Resolves a key to its binding when it is a known single-key shortcut allowed in the current mode, else null. */
export function resolveMapKeyBinding(key: string, editable: boolean): MapKeyBinding | null {
   const binding = MAP_KEY_BINDINGS[key.toLowerCase()];
   if (!binding) return null;
   if (binding.authoring && !editable) return null;
   return binding;
}

/** The live subkinds a key press reads when deciding arm-vs-cycle. */
export interface MapToolContext {
   tool: MapTool;
   regionKind: RegionKind;
   measureKind: MeasureKind;
}

/**
 * What a map hotkey resolves to, given the current tool: arm a tool, request a fit, enter assemble, or - when
 * the tool's own key is pressed while it is already active - advance its subkind (wrapping).
 */
export type MapKeyAction =
   | { type: 'setTool'; tool: MapTool }
   | { type: 'fit' }
   | { type: 'assemble' }
   | { type: 'setRegionKind'; kind: RegionKind }
   | { type: 'setMeasureKind'; kind: MeasureKind };

/** The entry after `current` in `order`, wrapping past the end (falls to the first for an unknown current). */
function nextInCycle<T>(order: readonly T[], current: T): T {
   const index = order.indexOf(current);
   return order[(index + 1) % order.length];
}

/**
 * Resolves a map hotkey to its action for the current tool, or null when the key is unbound / gated out. First
 * press of a tool's key arms it (keeping its last subkind); repeating the key while that tool is already active
 * cycles its subkind (Region shape, Measure kind). Fit and Assemble always re-fire; the pin keys (P/Q) each arm
 * their own subtype and never cycle.
 */
export function resolveMapKeyAction(key: string, editable: boolean, current: MapToolContext): MapKeyAction | null {
   const binding = resolveMapKeyBinding(key, editable);
   if (!binding) return null;
   if (binding.action === 'fit') return { type: 'fit' };
   if (binding.action === 'assemble') return { type: 'assemble' };
   // A repeat of the active tool's own key advances its subkind; every other case arms the tool.
   if (binding.action === 'region' && current.tool === 'region') {
      return { type: 'setRegionKind', kind: nextInCycle(REGION_KIND_ORDER, current.regionKind) };
   }
   if (binding.action === 'measure' && current.tool === 'measure') {
      return { type: 'setMeasureKind', kind: nextInCycle(MEASURE_KIND_ORDER, current.measureKind) };
   }
   return { type: 'setTool', tool: binding.action };
}
