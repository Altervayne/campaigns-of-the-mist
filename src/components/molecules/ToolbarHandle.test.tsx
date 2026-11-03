// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

/*
 * The hover handle shows Pop out only under a Pop out provider, and only while a window could open (hosting
 * gate, no tutorial). The click hands the provider the rect of the element the handle belongs to.
 */

const gate = { canHost: true };
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/elementWindow/useCanHostElementWindows', () => ({ useCanHostElementWindows: () => gate.canHost }));

import { ToolbarHandle } from './ToolbarHandle';
import { ElementPopOutContext } from './cards/ElementPopOutContext';
import { useTutorialStore } from '@/lib/tutorial/tutorialStore';

const popOutButton = () => screen.queryByRole('button', { name: 'ElementWindow.popOut' });

function Handle() {
   return (
      <div data-testid="element">
         <ToolbarHandle isEditing={false} isHovered cardTheme="" onFlip={() => {}} />
      </div>
   );
}

beforeEach(() => {
   gate.canHost = true;
   useTutorialStore.setState({ activeTutorialId: null });
});

afterEach(cleanup);

describe('ToolbarHandle Pop out', () => {
   it('is absent without a provider', () => {
      render(<Handle />);
      expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
      expect(popOutButton()).toBeNull();
   });

   it('opens the element beside itself under a provider', () => {
      const popOut = vi.fn();
      render(
         <ElementPopOutContext.Provider value={popOut}>
            <Handle />
         </ElementPopOutContext.Provider>,
      );

      fireEvent.click(popOutButton()!);
      expect(popOut).toHaveBeenCalledTimes(1);
      expect(popOut.mock.calls[0][0]).toEqual(screen.getByTestId('element').getBoundingClientRect());
   });

   it('is absent below the hosting gate and during a tutorial', () => {
      const popOut = vi.fn();
      const tree = (
         <ElementPopOutContext.Provider value={popOut}>
            <Handle />
         </ElementPopOutContext.Provider>
      );
      gate.canHost = false;
      const { rerender } = render(tree);
      expect(popOutButton()).toBeNull();

      gate.canHost = true;
      useTutorialStore.setState({ activeTutorialId: 'some-tutorial' });
      rerender(tree);
      expect(popOutButton()).toBeNull();
   });
});
