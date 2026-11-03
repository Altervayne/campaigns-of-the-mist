// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- Type Imports --
import type { ReactNode } from 'react';
import type { Card } from '@/lib/types/character';

/*
 * A live card window body writes only to the character that owns the card: a flip, a typed edit and a tapped
 * mention all land on the owner's store while another character is the active tab, and the active tab never
 * moves. Edit details opens the window's own dialog, and only while editing.
 */

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
// The menu primitives render inline, so the test drives the window's own wiring rather than Radix.
vi.mock('@/components/ui/dropdown-menu', () => ({
   DropdownMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
   DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
   DropdownMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
   DropdownMenuItem: ({ children, disabled, onSelect }: { children: ReactNode; disabled?: boolean; onSelect?: () => void }) => (
      <button type="button" disabled={disabled} onClick={() => onSelect?.()}>{children}</button>
   ),
}));

import { LiveCardWindowBody } from './LiveCardWindowBody';
import { ActiveCharacterStoreContext } from '@/lib/character/ActiveCharacterStoreContext';
import { disposeInstance, getOrCreateInstance, setActiveInstance } from '@/lib/character/characterStoreRegistry';
import { buildNewCharacter, type CharacterStore } from '@/lib/stores/characterStore';
import { liveElementFootprint } from '@/lib/elementWindow/elementWindowSize';
import { emptyChallengeDetails } from '@/lib/utils/character';

const challengeCard = (): Card => ({
   id: 'c1',
   title: 'Marrow-Hag',
   isFlipped: false,
   cardType: 'CHALLENGE_CARD',
   details: { ...emptyChallengeDetails('LEGENDS'), flavor: 'The mist carries {frightened-2}.' },
});

let owner: CharacterStore;
let activeTab: CharacterStore;
let ownerId: string;
let activeId: string;
let actionsSlot: HTMLElement;

const ownerCard = () => owner.getState().character!.cards.find((card) => card.id === 'c1')!;

/** Renders the body the window would, under an outer provider standing in for the active tab. */
function Harness({ editing }: { editing: boolean }) {
   const card = ownerCard();
   return (
      <ActiveCharacterStoreContext.Provider value={activeTab}>
         <LiveCardWindowBody instance={owner} card={card} readOnly={false} editing={editing} footprint={liveElementFootprint(card)} actionsSlot={actionsSlot} />
      </ActiveCharacterStoreContext.Provider>
   );
}

beforeEach(() => {
   const ownerCharacter = buildNewCharacter('LEGENDS');
   ownerCharacter.cards = [...ownerCharacter.cards, challengeCard()];
   ownerId = ownerCharacter.id;
   owner = getOrCreateInstance(ownerId);
   owner.getState().actions.loadCharacter(ownerCharacter, 'drawer-owner');

   const activeCharacter = buildNewCharacter('LEGENDS');
   activeId = activeCharacter.id;
   activeTab = getOrCreateInstance(activeId);
   activeTab.getState().actions.loadCharacter(activeCharacter, 'drawer-active');
   setActiveInstance(activeId);

   actionsSlot = document.createElement('div');
   document.body.appendChild(actionsSlot);
});

afterEach(() => {
   cleanup();
   actionsSlot.remove();
   disposeInstance(ownerId);
   disposeInstance(activeId);
});

describe('LiveCardWindowBody', () => {
   it('lands a flip and a typed edit on the owner, never on the active tab', () => {
      const tabBefore = activeTab.getState().character;
      const { rerender, unmount } = render(<Harness editing={false} />);

      fireEvent.click(screen.getByRole('button', { name: 'BoardView.flipEmbed' }));
      expect(ownerCard().isFlipped).toBe(true);

      rerender(<Harness editing />);
      fireEvent.change(screen.getByPlaceholderText('Common.whatThePlayersSee'), { target: { value: 'Bound to the reeds.' } });
      unmount();

      expect((ownerCard().details as { flavor: string }).flavor).toBe('Bound to the reeds.');
      // Both edits are steps of the owner's own history.
      expect(owner.temporal.getState().pastStates.length).toBeGreaterThanOrEqual(3);
      expect(activeTab.getState().character).toBe(tabBefore);
   });

   it('mints a tapped mention on the owning character while another character is active', () => {
      render(<Harness editing={false} />);

      const pill = screen.getAllByText((text) => text.includes('frightened'))[0];
      fireEvent.click(pill.closest('button')!);

      const statuses = owner.getState().character!.trackers.statuses;
      expect(statuses.map((status) => status.name)).toEqual(['frightened']);
      expect(statuses[0].tiers).toEqual([false, true, false, false, false, false]);
      expect(activeTab.getState().character!.trackers.statuses).toHaveLength(0);
   });

   it('opens the challenge editor over the window only while editing', () => {
      const { rerender } = render(<Harness editing={false} />);
      expect(screen.getByRole('button', { name: 'BoardView.editChallengeCard' })).toHaveProperty('disabled', true);

      rerender(<Harness editing />);
      fireEvent.click(screen.getByRole('button', { name: 'BoardView.editChallengeCard' }));
      expect(screen.getByText('ChallengeCard.editor.title')).toBeTruthy();
   });
});
