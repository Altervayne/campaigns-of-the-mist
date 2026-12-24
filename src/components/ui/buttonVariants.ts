/*
 * The one list of button ranks and sizes, shared by Button and IconButton. Filled is the single next thing
 * on a screen, outline the other actions, ghost everything that repeats, danger what loses work, and solid
 * destructive the final confirm.
 */

// -- Library Imports --
import { cva } from 'class-variance-authority';

/** The look of an on/off button that is on, for a hand-written button that cannot take a variant. */
export const ON_LOOK = 'bg-secondary text-secondary-foreground inset-ring-1 inset-ring-line';

const HOVER_INK = 'hover:text-[color:var(--hover-ink,var(--foreground))]';

export const BUTTON_BASE = [
   'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-sm text-sm font-medium outline-none',
   'disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
   'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
   'aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40',
   'aria-pressed:bg-secondary aria-pressed:text-secondary-foreground aria-pressed:inset-ring-1 aria-pressed:inset-ring-line',
].join(' ');

export const BUTTON_RANKS = {
   default: 'bg-primary font-semibold text-primary-foreground hover:bg-primary/90',
   destructive: 'bg-destructive font-semibold text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40',
   outline: `border border-line hover:bg-hover active:bg-pressed ${HOVER_INK}`,
   ghost: `hover:bg-hover active:bg-pressed ${HOVER_INK}`,
   danger: 'text-danger hover:bg-hover hover:text-danger active:bg-pressed',
   link: 'text-primary underline-offset-4 hover:underline',
};

export const buttonVariants = cva(`${BUTTON_BASE} gap-2 transition-all`, {
   variants: {
      variant: BUTTON_RANKS,
      size: {
         default: "h-9 px-4 py-2 has-[>svg]:px-3 [&_svg:not([class*='size-'])]:size-4.5",
         sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5 [&_svg:not([class*='size-'])]:size-4",
         lg: "h-11 px-6 has-[>svg]:px-4 [&_svg:not([class*='size-'])]:size-5",
         icon: "size-9 [&_svg:not([class*='size-'])]:size-4",
      },
   },
   defaultVariants: { variant: 'default', size: 'default' },
});

export const iconButtonVariants = cva(`${BUTTON_BASE} transition-colors`, {
   variants: {
      variant: BUTTON_RANKS,
      size: {
         default: 'h-9 w-9',
         sm: 'h-8 w-8',
         lg: 'h-11 w-11',
      },
   },
   defaultVariants: { variant: 'default', size: 'default' },
});
