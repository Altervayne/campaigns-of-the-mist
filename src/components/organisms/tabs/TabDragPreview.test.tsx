// @vitest-environment jsdom

// -- Library Imports --
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// -- Local Imports --
import { TabDragPreview } from './TabDragPreview';
import { getCharacterInstanceIds } from '@/lib/character/characterStoreRegistry';
import { disposePdfInstance, getOrCreatePdfInstance } from '@/lib/pdf/pdfStoreRegistry';

afterEach(() => {
   cleanup();
   disposePdfInstance('pdf-1');
});

it('names a dragged pdf after its document and leaves no character instance behind', () => {
   getOrCreatePdfInstance('pdf-1').setState({ doc: { id: 'pdf-1', title: 'Rules', assetHash: 'hash', coverAssetHash: null, pageCount: 4 } });

   render(<TabDragPreview tab={{ id: 'pdf-1', type: 'pdf' }} />);

   expect.soft(screen.queryByText('Rules')).not.toBeNull();
   expect.soft(getCharacterInstanceIds()).toEqual([]);
});

it('names an untitled pdf as a pdf', () => {
   render(<TabDragPreview tab={{ id: 'pdf-1', type: 'pdf' }} />);

   expect(screen.queryByText('Tabs.untitledPdf')).not.toBeNull();
});
