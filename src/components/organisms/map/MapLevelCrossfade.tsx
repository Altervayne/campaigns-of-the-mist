// -- React Imports --
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Component Imports --
import { MapRegionShapes } from './MapRegionShapes';
import { MapRegionChrome } from './MapRegionChrome';
import { MapFrozenPins } from './MapFrozenPins';
import { MapFrozenBase } from './MapFrozenBase';

// -- Store Imports --
import { useMapStore } from '@/lib/stores/mapStore';

/** Cross-dissolve duration; under the fly-in's so the frozen level clears before the settle finishes. */
const DISSOLVE_MS = 280;

/** Shared empty set for the frozen chrome's filter props (the cover shows every place, never re-filtering). */
const NO_EXCLUSIONS: ReadonlySet<string> = new Set();
/** Inert callbacks for the reused presentational components; the cover renders them non-interactive. */
const noop = () => {};

/*
 * The level cross-fade cover: a frozen snapshot of the level being left, held opaque over the loading surface
 * while the incoming level paints underneath, then dissolved away once that level decodes. Mounted only while a
 * motion transition holds a captured `previousLevel`; reduced motion / jumps capture none, so nothing renders.
 * The frozen frame mirrors the image layer's world transform exactly and redraws the outgoing markup (region
 * shapes + pins + enter pills) statically over the base, so the dissolve reads as one full level fading into the
 * next with no jump and no markup pop. All markup is inert and driven by the snapshot, never the live store.
 * Keyed by the snapshot url so a fast re-nav remounts clean.
 */

export function MapLevelCrossfade() {
   const previousLevel = useMapStore((state) => state.previousLevel);
   const textureReady = useMapStore((state) => state.textureReady);

   // The screen-space chrome (enter pills) clamps into the surface rect; measure the cover (surface-sized) before
   // paint so the frozen pills sit exactly where the live layer had them, with no first-frame misplacement.
   const coverRef = useRef<HTMLDivElement>(null);
   const [clipRect, setClipRect] = useState({ width: 0, height: 0 });
   const snapshotUrl = previousLevel?.url;
   useLayoutEffect(() => {
      const el = coverRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setClipRect({ width: rect.width, height: rect.height });
   }, [snapshotUrl]);

   // End the transition (revoking the frozen url) once the dissolve settles; the safety timeout backs this up.
   const handleDissolveDone = useCallback(() => {
      if (!textureReady) return;
      const { transition, actions } = useMapStore.getState();
      if (transition) actions.endTransition(transition.runId);
   }, [textureReady]);

   const brokenIdSet = useMemo(() => new Set(previousLevel?.brokenLinkRegionIds ?? []), [previousLevel?.brokenLinkRegionIds]);

   if (!previousLevel) return null;
   const { url, bitmap, dims, viewport, kind, regions, pins, legend, chromeScale } = previousLevel;

   return (
      <motion.div
         ref={coverRef}
         key={url}
         className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
         aria-hidden
         data-level-crossfade={kind}
         initial={{ opacity: 1 }}
         animate={{ opacity: textureReady ? 0 : 1 }}
         transition={{ duration: DISSOLVE_MS / 1000, ease: [0.22, 1, 0.36, 1] }}
         onAnimationComplete={handleDissolveDone}
      >
         {/* Frozen world layer: transform mirrors MapImageLayer so the frame sits where the level was. */}
         <div
            className="absolute left-0 top-0 origin-top-left"
            style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }}
         >
            {/* Frozen base: decoded pixels via canvas (in-frame) when on hand, else the re-decoding <img>. */}
            <MapFrozenBase bitmap={bitmap} url={url} dims={dims} />
            {/* Region shapes (SVG, in the world layer), inert: the outgoing fills + outlines. */}
            <MapRegionShapes regions={regions} dims={dims} zoom={viewport.zoom} interactive={false} editable={false} selectedId={null} excludedPlaceIds={NO_EXCLUSIONS} filterMode="dim" onSelect={noop} onOpenDetails={noop} onContextMenu={noop} onMove={noop} />
         </div>

         {/* Frozen pins (screen-space), inert: the outgoing POIs + quick stamps. */}
         <MapFrozenPins pins={pins} legend={legend} viewport={viewport} chromeScale={chromeScale} />

         {/* Frozen enter pills (screen-space), inert: the outgoing region chrome. */}
         <MapRegionChrome regions={regions} viewport={viewport} clipRect={clipRect} interactive={false} selectedId={null} excludedPlaceIds={NO_EXCLUSIONS} filterMode="dim" chromeScale={chromeScale} brokenIds={brokenIdSet} onEnter={noop} />
      </motion.div>
   );
}
