// -- Library Imports --
import { describe, expect, it, vi } from 'vitest';

// -- Local Imports --
import { runLinkAction } from './runLinkAction';

// -- Type Imports --
import type { RunLinkActionDeps } from './runLinkAction';

function makeDeps(overrides: Partial<RunLinkActionDeps> = {}): RunLinkActionDeps {
   return { openEntityTab: vi.fn(), scrollToSection: vi.fn(), revealInDrawer: vi.fn(), ...overrides };
}

describe('runLinkAction - open-element-window', () => {
   it('opens the window when the surface supplies the dep', () => {
      const openElementWindow = vi.fn();
      const deps = makeDeps({ openElementWindow });
      runLinkAction({ type: 'open-element-window', drawerItemId: 'd1' }, deps);
      expect(openElementWindow).toHaveBeenCalledWith('d1');
      expect(deps.revealInDrawer).not.toHaveBeenCalled();
   });

   it('reveals in the drawer when the dep is missing', () => {
      const deps = makeDeps();
      runLinkAction({ type: 'open-element-window', drawerItemId: 'd1' }, deps);
      expect(deps.revealInDrawer).toHaveBeenCalledWith('d1');
   });
});
