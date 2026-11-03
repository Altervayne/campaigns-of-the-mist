// -- Component Imports --
import { ChallengeCardEditor } from '@/components/organisms/dialogs/ChallengeCardEditor';
import { CreateCardDialog } from '@/components/organisms/dialogs/CreateCardDialog';

// -- Type Imports --
import type { WindowCardEditDialogsState } from '@/hooks/elementWindow/useWindowCardEditDialogs';
import type { GameSystem } from '@/lib/types/drawer';

/**
 * The details dialogs a card window opens over itself: the theme card dialog in edit mode and the challenge
 * editor. Both portal out of the window, so the wrapper stops their pointer events from bubbling back into
 * the window through the React tree.
 */
export function WindowCardEditDialogs({ dialogs, game }: { dialogs: WindowCardEditDialogsState; game: GameSystem }) {
   return (
      <div className="contents" onPointerDown={(event) => event.stopPropagation()}>
         <CreateCardDialog
            isOpen={dialogs.themeCard !== null}
            onOpenChange={(isOpen) => { if (!isOpen) dialogs.closeTheme(); }}
            onConfirm={dialogs.confirmTheme}
            mode="edit"
            cardData={dialogs.themeCard ?? undefined}
            game={game}
         />
         <ChallengeCardEditor
            isOpen={dialogs.challengeCard !== null}
            onOpenChange={(isOpen) => { if (!isOpen) dialogs.closeChallenge(); }}
            card={dialogs.challengeCard}
            modal
         />
      </div>
   );
}
