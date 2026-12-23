// -- Local Imports --
import { WORKSPACE_KEY } from '@/lib/character/workspaceSession';

/** Puts back the stored workspace exactly as it was when the demo was seeded. */
export function restoreWorkspaceBytes(priorWorkspaceRaw: string | null): void {
   try {
      if (priorWorkspaceRaw === null) localStorage.removeItem(WORKSPACE_KEY);
      else localStorage.setItem(WORKSPACE_KEY, priorWorkspaceRaw);
   } catch {
      // localStorage unavailable: nothing was persisted, nothing to restore.
   }
}
