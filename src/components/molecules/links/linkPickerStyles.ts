/** A row of the picker's cmdk list. */
export const ITEM_CLASS =
   'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground';

/** A row of a picker step: same look as a picker item, but hover-driven since it lives outside the cmdk list. */
export const STEP_ITEM_CLASS =
   'flex w-full cursor-pointer select-none items-center gap-2 rounded px-2 py-1.5 text-sm text-popover-foreground outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground';
