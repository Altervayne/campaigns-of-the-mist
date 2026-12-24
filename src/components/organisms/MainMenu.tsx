// -- React Imports --
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Other Library Imports --
import { motion } from 'framer-motion';

// -- Component Imports --
import { MistBank } from '@/components/mist/MistBank';
import type { MistLayer } from '@/components/mist/MistBank';
import { TabTypeChooser } from '@/components/molecules/TabTypeChooser';
import { Scroller } from '@/components/ui/Scroller';

/** Slow enough to read as weather rather than motion. */
const MIST_LAYERS: readonly MistLayer[] = [
   { edge: 0.3, rest: 0.16, top: 135, rise: 150, seconds: 200, blur: 3 },
   { edge: 0.3, rest: 0.16, top: 230, rise: 140, seconds: 160, blur: 1 },
   { edge: 0.32, rest: 0.18, top: 320, rise: 120, seconds: 230 },
];

const MainMenu: React.FC = () => {
   const { t } = useTranslation();

   // Bottom scroll cue: shown only while there's more content below the fold.
   const scrollRef = useRef<HTMLDivElement>(null);
   const contentRef = useRef<HTMLDivElement>(null);
   const [canScrollDown, setCanScrollDown] = useState(false);
   useEffect(() => {
      const el = scrollRef.current;
      if (!el) return;
      const update = () => setCanScrollDown(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
      update();
      el.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      // Observe the CONTENT (not the fixed-size scroll box) so the cue re-checks when the page reflows.
      const observer = new ResizeObserver(update);
      if (contentRef.current) observer.observe(contentRef.current);
      return () => {
         el.removeEventListener('scroll', update);
         window.removeEventListener('resize', update);
         observer.disconnect();
      };
   }, []);

   return (
      <Scroller ref={scrollRef} className="h-full w-full bg-linear-to-br from-background via-background to-muted/20">
       {/* Content layer: fills the viewport when short, grows when tall; sits above the mist. */}
       <div ref={contentRef} className="relative z-10 flex min-h-full w-full flex-col items-center">

         <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="relative z-10 flex w-full max-w-6xl flex-col items-center gap-10 p-8 pt-12"
         >
            {/* Header */}
            <div className="flex w-full flex-col items-center gap-6 text-center">
               {/* Wordmark banner, masked so it takes the theme foreground colour and reads on any theme. */}
               <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2, duration: 0.4 }}
                  role="img"
                  aria-label={t('MainMenu.title')}
                  className="aspect-[372/144] w-[34rem] max-w-[90%] bg-foreground"
                  style={{
                     maskImage: 'url(/icons/banner.svg)',
                     WebkitMaskImage: 'url(/icons/banner.svg)',
                     maskRepeat: 'no-repeat',
                     WebkitMaskRepeat: 'no-repeat',
                     maskPosition: 'center',
                     WebkitMaskPosition: 'center',
                     maskSize: 'contain',
                     WebkitMaskSize: 'contain',
                  }}
               />
               <p className="text-muted-foreground max-w-md">
                  {t('MainMenu.welcome')}
               </p>
            </div>

            {/* The shared tab-type chooser: one click on a game card or the board card creates that tab. */}
            <motion.div
               data-tutorial="main-menu-chooser"
               initial={{ opacity: 0, y: 20 }}
               animate={{ opacity: 1, y: 0 }}
               transition={{ delay: 0.3 }}
               className="w-full max-w-3xl"
            >
               <TabTypeChooser />
            </motion.div>
         </motion.div>
       </div>

       {/* Mist: stuck to the bottom of the scrollport so it stays in view at any scroll depth. */}
       <div className="pointer-events-none sticky bottom-0 z-0 h-0 w-full">
          <MistBank seed={2} layers={MIST_LAYERS} fade={200} className="top-auto h-[34rem]" />
       </div>

       {/* Scroll cue: a soft shadow along the bottom edge while more content sits below the fold. */}
       <div
          className="pointer-events-none sticky bottom-0 z-20 h-0 w-full transition-opacity duration-300"
          style={{ opacity: canScrollDown ? 1 : 0 }}
       >
          <div className="absolute bottom-0 left-0 right-0 h-20" style={{ background: 'linear-gradient(to top, rgb(0 0 0 / 0.3), rgb(0 0 0 / 0.08) 45%, transparent)' }} />
       </div>
      </Scroller>
   );
};

export default MainMenu;