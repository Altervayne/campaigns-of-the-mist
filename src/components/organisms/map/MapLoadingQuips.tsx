// -- React Imports --
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/*
 * A rotating map-themed caption for the import overlay. A big image takes a moment to decode and store,
 * so the wait gets a little cartographer's flavour instead of a bare spinner. Cycles a shuffled order so
 * repeat imports don't always open on the same line; `prefers-reduced-motion` holds a single line.
 */

const QUIP_KEYS = [
   'MapView.quips.unrolling',
   'MapView.quips.surveying',
   'MapView.quips.inking',
   'MapView.quips.naming',
   'MapView.quips.marking',
   'MapView.quips.folding',
] as const;

const CYCLE_MS = 2500;

/** Fisher-Yates shuffle of the quip key indices, so each import opens on a different line. */
function shuffledOrder(): number[] {
   const order = QUIP_KEYS.map((_, index) => index);
   for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
   }
   return order;
}

export function MapLoadingQuips() {
   const { t } = useTranslation();
   const [order] = useState(shuffledOrder);
   const [step, setStep] = useState(0);

   useEffect(() => {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduceMotion) return;
      const timer = window.setInterval(() => setStep((s) => s + 1), CYCLE_MS);
      return () => window.clearInterval(timer);
   }, []);

   return <span className="text-sm text-muted-foreground">{t(QUIP_KEYS[order[step % order.length]])}</span>;
}
