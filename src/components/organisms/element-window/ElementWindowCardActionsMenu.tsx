// -- React Imports --
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

// -- Icon Imports --
import { Edit2 } from 'lucide-react';

// -- Component Imports --
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { CardActionControl } from '@/components/organisms/board/items/card-actions/CardActionControl';
import { CardEditDialogButton } from '@/components/organisms/board/items/card-actions/CardEditDialogButton';
import { CardExpandButton } from '@/components/organisms/board/items/card-actions/CardExpandButton';
import { CardFlipButton } from '@/components/organisms/board/items/card-actions/CardFlipButton';
import { CardViewModeButton } from '@/components/organisms/board/items/card-actions/CardViewModeButton';
import { ChallengeCardEditor } from '@/components/organisms/dialogs/ChallengeCardEditor';
import { ElementWindowMoreActions } from './ElementWindowMoreActions';

// -- Utils Imports --
import { cardEditDialogKind } from '@/lib/elementWindow/cardEditDialogKind';

// -- Type Imports --
import type { WindowCardDisplay } from '@/lib/elementWindow/windowDisplayState';
import type { Card } from '@/lib/types/character';

/** Edit details handed to a host that renders the details dialogs itself. */
interface HostedEditDetails {
   onOpen: () => void;
   disabled: boolean;
}

/**
 * Locked: the display actions change only what this window shows (through `onDisplayChange`) and Edit details
 * is off. Unlocked: every action runs on the host store in context, like a board copy's toolbar. With
 * `editDetails` the host owns the details dialogs, and theme cards get their dialog too.
 */
type ElementWindowCardActionsMenuProps =
   | { card: Card; locked: true; onDisplayChange: (patch: Partial<WindowCardDisplay>) => void; editDetails?: never }
   | { card: Card; locked: false; onDisplayChange?: never; editDetails?: HostedEditDetails };

/**
 * The More actions menu of a card window: the action set a board copy carries in its toolbar (Flip, view mode,
 * Expand, Edit details), with the same visibility rules. An image card has no back and no menu. The full editor
 * dialog lives outside the menu, which unmounts its items as it closes.
 */
export function ElementWindowCardActionsMenu({ card, locked, onDisplayChange, editDetails }: ElementWindowCardActionsMenuProps) {
   const { t } = useTranslation();
   const [isEditorOpen, setIsEditorOpen] = useState(false);
   if (card.cardType === 'IMAGE_CARD') return null;

   const isChallenge = card.cardType === 'CHALLENGE_CARD';
   const isExpanded = isChallenge && card.expanded === true;
   const isFlip = (card.viewMode ?? 'FLIP') === 'FLIP';
   // Undefined while unlocked, so each control falls back to the host store.
   const local = locked ? onDisplayChange : undefined;
   const isThemeEditable = editDetails !== undefined && cardEditDialogKind(card) === 'theme';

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
               {isChallenge && (
                  <CardEditDialogButton
                     variant="menu"
                     card={card}
                     disabled={locked || editDetails?.disabled}
                     onOpen={editDetails ? editDetails.onOpen : () => setIsEditorOpen(true)}
                  />
               )}
               {isThemeEditable && (
                  <CardActionControl
                     variant="menu"
                     icon={<Edit2 className="h-4 w-4" />}
                     label={t('CreateCardDialog.editTitle')}
                     disabled={editDetails.disabled}
                     onActivate={editDetails.onOpen}
                  />
               )}
            </DropdownMenuContent>
         </DropdownMenu>
         {isChallenge && !locked && !editDetails && (
            <ChallengeCardEditor isOpen={isEditorOpen} onOpenChange={setIsEditorOpen} card={isEditorOpen ? card : null} modal />
         )}
      </>
   );
}
