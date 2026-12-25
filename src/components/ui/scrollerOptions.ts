import type { PartialOptions } from 'overlayscrollbars';

export type ScrollerOrientation = 'vertical' | 'horizontal' | 'both';
export type ScrollerType = 'auto' | 'always' | 'scroll' | 'hover';

/** Maps the public scroll props to overlayscrollbars options. */
export function osOptions(orientation: ScrollerOrientation, type: ScrollerType, hideBar: boolean, paper = false): PartialOptions {
   return {
      scrollbars: {
         // `paper` swaps the token bar for a `currentColor` one that reads on colored card/note paper.
         theme: paper ? 'os-theme-cotm-paper' : 'os-theme-cotm',
         autoHide: type === 'always' ? 'never' : type === 'scroll' ? 'scroll' : 'leave',
         visibility: hideBar ? 'hidden' : 'auto',
      },
      overflow: {
         x: orientation === 'vertical' ? 'hidden' : 'scroll',
         y: orientation === 'horizontal' ? 'hidden' : 'scroll',
      },
   };
}
