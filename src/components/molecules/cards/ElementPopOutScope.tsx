// -- React Imports --
import { useCallback, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

// -- Component Imports --
import { ElementPopOutContext } from './ElementPopOutContext';

// -- Utils Imports --
import { liveElementName } from '@/lib/elementWindow/liveElement';
import { openElementWindow } from '@/lib/elementWindow/openElementWindow';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { LiveElement, LiveElementAddress } from '@/lib/elementWindow/liveElement';
import type { ElementWindowAnchor } from '@/lib/stores/elementWindowStore';

interface ElementPopOutScopeProps {
   address: LiveElementAddress;
   element: LiveElement;
   children: ReactNode;
}

/**
 * Gives one sheet element its Pop out callback. The callback is stable for the element's lifetime and reads
 * the latest address and name when it runs, so an edit on the sheet never re-renders the handle.
 */
export function ElementPopOutScope({ address, element, children }: ElementPopOutScopeProps) {
   const { t } = useTranslation();
   const latestRef = useRef({ address, element, t });
   useEffect(() => {
      latestRef.current = { address, element, t };
   });

   const popOut = useCallback((anchor: ElementWindowAnchor | null) => {
      const latest = latestRef.current;
      openElementWindow(latest.address, { label: liveElementName(latest.element, latest.t), anchor });
   }, []);

   return <ElementPopOutContext.Provider value={popOut}>{children}</ElementPopOutContext.Provider>;
}
