// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { reloadIntoLatestVersion } = vi.hoisted(() => ({ reloadIntoLatestVersion: vi.fn(async () => {}) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/lib/utils/reloadIntoLatestVersion', () => ({ reloadIntoLatestVersion }));

// -- Local Imports --
import { NewerVersionGate } from './NewerVersionGate';
import { DrawerDatabase, drawerDatabase } from '@/lib/drawer/drawerDatabase';
import { createNoteStore } from '@/lib/stores/noteStore';
import { importNote } from '@/lib/notes/noteRepository';
import { useInputDebouncer } from '@/hooks/useInputDebouncer';

afterEach(cleanup);

const store = createNoteStore();

function NoteBodyField() {
   const body = store((state) => state.note?.body ?? '');
   const [value, setValue] = useInputDebouncer(body, store.getState().actions.updateBody);
   return <input aria-label="body" value={value} onChange={(event) => setValue(event.target.value)} />;
}

describe('NewerVersionGate', () => {
   it('swaps the app for the reload screen, saving what was being typed', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const scratch = { id: 'scratch-note', title: 'Scratch', body: 'old' };
      await importNote(scratch, null);
      store.getState().actions.loadNote(scratch);
      render(<NewerVersionGate><NoteBodyField /></NewerVersionGate>);
      expect(screen.queryByRole('alertdialog')).toBeNull();

      fireEvent.change(screen.getByLabelText('body'), { target: { value: 'typed last' } });
      const newer = new DrawerDatabase();
      newer.version(14).stores({ containers: 'id' });
      await act(async () => { await newer.open(); });

      const dialog = await screen.findByRole('alertdialog', { name: 'NewerVersion.upgradedElsewhereTitle' });
      expect(dialog.textContent).toContain('NewerVersion.upgradedElsewhereBody');
      expect(screen.queryByLabelText('body')).toBeNull();
      expect(drawerDatabase.isOpen()).toBe(false);
      expect((await newer.notes.get('scratch-note'))?.body).toBe('typed last');

      const button = screen.getByRole('button', { name: 'NewerVersion.reload' });
      expect(document.activeElement).toBe(button);
      fireEvent.click(button);
      fireEvent.click(button);
      await waitFor(() => expect(reloadIntoLatestVersion).toHaveBeenCalledTimes(1));
      newer.close();
   });
});
