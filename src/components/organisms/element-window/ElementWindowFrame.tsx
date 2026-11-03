// -- React Imports --
import type { ComponentProps, ReactNode } from 'react';

// -- Icon Imports --
import type { LucideIcon } from 'lucide-react';

// -- Component Imports --
import { BoardFloatingWindow } from '@/components/organisms/board/windows/BoardFloatingWindow';
import { ElementWindowKindIcon } from './ElementWindowKindIcon';
import { ElementWindowLoading } from './ElementWindowLoading';
import { ElementWindowModeControl } from './ElementWindowModeControl';
import type { ElementWindowModeKind } from './ElementWindowModeControl';
import { ElementWindowOwnerRow } from './ElementWindowOwnerRow';
import type { ElementWindowOwner } from './ElementWindowOwnerRow';
import { ElementWindowRecordChip } from './ElementWindowRecordChip';

// -- Utils Imports --
import { cn } from '@/lib/utils';

/** What the window's content is: a live sheet element, a saved drawer row, a board copy, or a deleted source. */
export type ElementWindowRecord = 'live' | 'saved' | 'copy' | 'sourceRemoved';

/** Window placement and stacking props forwarded to the floating-window adapter. */
type WindowPassthrough = Pick<
   ComponentProps<typeof BoardFloatingWindow>,
   'initialScreen' | 'width' | 'height' | 'fixedSize' | 'minSize' | 'persistKey' | 'zIndex' | 'focusState' | 'flash' | 'escapeCloses' | 'onFocus' | 'onClose' | 'className'
>;

/** What the host decides for every window, whatever its body: placement, stacking, focus, identity and close. */
export type ElementWindowShellProps = Required<
   Pick<WindowPassthrough, 'initialScreen' | 'zIndex' | 'focusState' | 'escapeCloses' | 'onFocus' | 'onClose' | 'className'>
> & Pick<WindowPassthrough, 'flash'>;

interface ElementWindowFrameProps extends WindowPassthrough {
   title: string;
   /** Glyph in the kind square. */
   kindIcon: LucideIcon;
   /** Card-type class whose header tint the kind square takes. Omit for a neutral square. */
   cardClassName?: string;
   record: ElementWindowRecord;
   /** Shows the transient Updated chip after the record. */
   updated?: boolean;
   /** Overflow trigger, placed between the chips and the mode control. */
   moreActions?: ReactNode;
   /** Pencil pressed (editing) or padlock open (unlocked). */
   modeActive?: boolean;
   onModeToggle?: () => void;
   owner: ElementWindowOwner;
   /** Shows Find in drawer on the owner row; given only by drawer-backed windows. */
   onFindInDrawer?: () => void;
   /** Replaces the body with the loading placeholder and disables the mode control. */
   loading?: boolean;
   banner?: ReactNode;
   footer?: ReactNode;
   /** Stretches the body to the mat's full width (resizable documents) instead of centering it. */
   fillBody?: boolean;
   children: ReactNode;
}

/** A saved drawer row is gated by a padlock; live elements and copies by a pencil; a removed source has no gate. */
function modeKindFor(record: ElementWindowRecord): ElementWindowModeKind | null {
   if (record === 'saved') return 'lock';
   if (record === 'sourceRemoved') return null;
   return 'pencil';
}

/*
 * The visual frame of an element window, composed over the floating-window adapter. Row 1 (kind square, name,
 * record chips, overflow slot, mode control; the close button comes from the package) is the draggable title
 * bar. Row 2 (owner trail, Find in drawer) and the banner sit in the body above the scroller, the footer below
 * it. Three layers: the frosted shell, a neutral mat inside the scroller, and the element's own paper. The
 * frame takes plain props only and knows no store; the window root is a size container for the chips.
 */
export function ElementWindowFrame({
   title,
   kindIcon,
   cardClassName,
   record,
   updated,
   moreActions,
   modeActive = false,
   onModeToggle,
   owner,
   onFindInDrawer,
   loading = false,
   banner,
   footer,
   fillBody = false,
   escapeCloses = false,
   className,
   children,
   ...windowProps
}: ElementWindowFrameProps) {
   const modeKind = modeKindFor(record);

   return (
      <BoardFloatingWindow
         {...windowProps}
         bounds="viewport"
         escapeCloses={escapeCloses}
         title={title}
         leading={<ElementWindowKindIcon icon={kindIcon} cardClassName={cardClassName} />}
         headerActions={
            <>
               <ElementWindowRecordChip kind={record} />
               {updated && <ElementWindowRecordChip kind="updated" />}
               {moreActions}
               {modeKind && <ElementWindowModeControl kind={modeKind} active={modeActive} disabled={loading} onToggle={() => onModeToggle?.()} />}
            </>
         }
         bodyHeader={
            <>
               <ElementWindowOwnerRow owner={owner} onFindInDrawer={onFindInDrawer} />
               {banner}
            </>
         }
         bodyFooter={footer}
         // A filled body grows the mat to the scroll area's height, so a short document still spans the window.
         scrollContentClassName={fillBody ? 'flex flex-col' : undefined}
         className={cn(
            '@container',
            // Row 1 is a 32px bar with tighter padding than the package default.
            '[&_.paw-window-titlebar]:h-8 [&_.paw-window-titlebar]:gap-1.5 [&_.paw-window-titlebar]:py-0 [&_.paw-window-titlebar]:pr-[5px] [&_.paw-window-titlebar]:pl-2',
            className,
         )}
      >
         <div className={cn('flex min-h-full justify-center bg-muted/40 px-[11px] py-2', fillBody && 'flex-1', loading ? 'items-center' : fillBody ? 'items-stretch' : 'items-start')}>
            {loading ? <ElementWindowLoading /> : children}
         </div>
      </BoardFloatingWindow>
   );
}
