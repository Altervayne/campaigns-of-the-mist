// -- React Imports --
import { useEffect, type ReactNode } from 'react';

// -- Other Library Imports --
import { motion, useReducedMotion } from 'framer-motion';

// -- Store Imports --
import { useMapStore, useMapActions } from '@/lib/stores/mapStore';

/** Fly-in duration; the timeout fallback clears the transition even if the animation callback never fires. */
const TRANSITION_MS = 340;

/*
 * The node fly-in: wraps the surface and gives each descent/ascent a short entrance so a node swap reads as
 * moving through space, not a hard cut. Descending punches in from the entered region's on-screen centre
 * (transform-origin follows `fromRect`), so the child appears to grow from where you clicked; ascending
 * settles out from a slight zoom. Keyed by node + run id so a fast enter -> back -> enter restarts cleanly,
 * and it clears itself on completion. `prefers-reduced-motion` cuts straight to the node. Correctness never
 * depends on the animation: the children always render at their final state.
 */

export function MapTransitionController({ children }: { children: ReactNode }) {
   const transition = useMapStore((state) => state.transition);
   const currentNodeId = useMapStore((state) => state.nav.currentNodeId);
   // The fly-in waits for the incoming base texture so it plays WITH the cross-fade dissolve, not under the cover.
   const textureReady = useMapStore((state) => state.textureReady);
   const { endTransition } = useMapActions();
   const reduce = useReducedMotion() ?? false;

   // Safety net: clear the transition after its duration even if `onAnimationComplete` never fires, so a
   // stuck animation can never leave the surface mis-scaled.
   const transitionRunId = transition?.runId;
   useEffect(() => {
      if (transitionRunId === undefined) return;
      const timer = window.setTimeout(() => endTransition(transitionRunId), TRANSITION_MS + 120);
      return () => window.clearTimeout(timer);
   }, [transitionRunId, endTransition]);

   if (reduce) {
      return <div className="absolute inset-0">{children}</div>;
   }

   const origin = transition?.fromRect
      ? `${transition.fromRect.x + transition.fromRect.width / 2}px ${transition.fromRect.y + transition.fromRect.height / 2}px`
      : 'center';
   // Entrance offset only while a transition runs; a plain open (or the resting frame after one) sits still. The
   // descend punch-in stays subtle so the cross-fade dissolve reads as the primary motion.
   const initialScale = transition ? (transition.kind === 'enter' ? 1.08 : 0.95) : 1;
   const initialOpacity = transition ? 0.25 : 1;
   // Hold at the entrance until the incoming texture decodes, then settle to rest; a plain open sits at rest.
   const animateTo = transition && !textureReady ? { scale: initialScale, opacity: initialOpacity } : { scale: 1, opacity: 1 };

   return (
      // Keyed by the displayed NODE, not the transition run id: the entrance replays on every descent/ascent
      // (the node changes), but clearing the transition keeps this same wrapper mounted - so the image layer
      // never remounts and blanks in the gap between the fly-in and its resting frame.
      <motion.div
         key={currentNodeId ?? 'none'}
         className="absolute inset-0"
         style={{ transformOrigin: origin }}
         initial={{ scale: initialScale, opacity: initialOpacity }}
         animate={animateTo}
         transition={{ duration: TRANSITION_MS / 1000, ease: [0.22, 1, 0.36, 1] }}
         onAnimationComplete={() => { if (transition && textureReady) endTransition(transition.runId); }}
      >
         {children}
      </motion.div>
   );
}
