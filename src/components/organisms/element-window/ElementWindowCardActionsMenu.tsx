// -- React Imports --
import { useState } from 'react';

// -- Component Imports --
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { CardEditDialogButton } from '@/components/organisms/board/items/card-actions/CardEditDialogButton';
import { CardExpandButton } from '@/components/organisms/board/items/card-actions/CardExpandButton';
import { CardFlipButton } from '@/components/organisms/board/items/card-actions/CardFlipButton';
import { CardViewModeButton } from '@/components/organisms/board/items/card-actions/CardViewModeButton';
import { ChallengeCardEditor } from '@/components/organisms/dialogs/ChallengeCardEditor';
import { ElementWindowMoreActions } from './ElementWindowMoreActions';

// -- Type Imports --
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Card } from '@/lib/types/character';

/**
 * Locked: the display actions change only what this window shows (through `onDisplayChange`) and Edit details
 * is off. Unlocked: every action runs on the host store in context, like a board copy's toolbar.
 */
type ElementWindowCardActionsMenuProps =
   | { card: Card; locked: true; onDisplayChange: (patch: Partial<WindowCardDisplay>) => void }
   | { card: Card; locked: false; onDisplayChange?: never };

/**
 * The More actions menu of a card window: the action set a board copy carries in its toolbar (Flip, view mode,
 * Expand, Edit details), with the same visibility rules. An image card has no back and no menu. The full editor
 * dialog lives outside the menu, which unmounts its items as it closes.
 */
export function ElementWindowCardActionsMenu({ card, locked, onDisplayChange }: ElementWindowCardActionsMenuProps) {
   const [isEditorOpen, setIsEditorOpen] = useState(false);
   if (card.cardType === 'IMAGE_CARD') return null;

   const isChallenge = card.cardType === 'CHALLENGE_CARD';
   const isExpanded = isChallenge && card.expanded === true;
   const isFlip = (card.viewMode ?? 'FLIP') === 'FLIP';
   // Undefined while unlocked, so each control falls back to the host store.
   const local = locked ? onDisplayChange : undefined;

   return (
      <>
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <ElementWindowMoreActions />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44" onPointerDown={(event) => event.stopPropagation()}>
               {!isExpanded && isFlip && (
                  <CardFlipButton variant="menu" cardId={card.id} onFlip={local && (() => local({ isFlipped: !card.isFlipped }))} />
               )}
               {!isExpanded && (
                  <CardViewModeButton
                     variant="menu"
                     cardId={card.id}
                     viewMode={card.viewMode}
                     onChange={local && ((viewMode) => local({ viewMode }))}
                  />
               )}
               {isChallenge && (
                  <CardExpandButton
                     variant="menu"
                     cardId={card.id}
                     isExpanded={isExpanded}
                     onChange={local && ((expanded) => local({ expanded }))}
                  />
               )}
               {isChallenge && <CardEditDialogButton variant="menu" card={card} disabled={locked} onOpen={() => setIsEditorOpen(true)} />}
            </DropdownMenuContent>
         </DropdownMenu>
         {isChallenge && !locked && (
            <ChallengeCardEditor isOpen={isEditorOpen} onOpenChange={setIsEditorOpen} card={isEditorOpen ? card : null} modal />
         )}
      </>
   );
}
