// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { ConnectionLabelPopover } from './ConnectionLabelPopover';
import { listBufferedEdits } from '@/lib/save/bufferedEdits';

// -- Type Imports --
import type { ConnectionStyle } from '@/lib/types/board';

/* The open label field commits what was typed, never a label it is only behind. */

class ResizeObserverStub {
   observe() {}
   unobserve() {}
   disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const onChange = vi.fn();
const labelled = (label: string) => <ConnectionLabelPopover style={{ label } as ConnectionStyle} onChange={onChange} onColorPreview={() => {}} />;
const commitAll = () => listBufferedEdits().forEach((commit) => commit());

afterEach(() => {
   cleanup();
   vi.clearAllMocks();
});

describe('ConnectionLabelPopover', () => {
   it('commits only a typed label', () => {
      const { rerender } = render(labelled('Rivals'));
      fireEvent.click(screen.getByTitle('BoardView.connectionLabel'));
      rerender(labelled('Allies'));
      commitAll();
      expect(onChange).not.toHaveBeenCalled();

      fireEvent.change(screen.getByPlaceholderText('BoardView.connectionLabelPlaceholder'), { target: { value: 'Kin' } });
      commitAll();
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ label: 'Kin' });
   });
});
