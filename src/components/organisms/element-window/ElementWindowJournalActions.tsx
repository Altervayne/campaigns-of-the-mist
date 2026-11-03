// -- Component Imports --
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ElementWindowMoreActions } from './ElementWindowMoreActions';

/**
 * The More actions popover of a journal window being edited. Its content is a slot the journal body portals
 * its page actions into (add page, remove page, bookmark), the same controls a board journal shows in its
 * selection toolbar. The slot exists only while the popover is open.
 */
export function ElementWindowJournalActions({ onSlot }: { onSlot: (node: HTMLElement | null) => void }) {
   return (
      <Popover>
         <PopoverTrigger asChild>
            <ElementWindowMoreActions />
         </PopoverTrigger>
         <PopoverContent align="start" className="flex w-auto gap-1 p-1" onPointerDown={(event) => event.stopPropagation()}>
            <div ref={onSlot} className="contents" />
         </PopoverContent>
      </Popover>
   );
}
