// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';

// -- Local Imports --
import { TagChip } from './TagChip';

// -- Type Imports --
import type { TagChipTag } from './TagChip';

/*
 * TagChip renders a tag per its `display`: a label-only pill, a pill with the mark and label, or an icon-only
 * chip whose name lives in a hover tooltip. A set color fills the chip; a missing `display` falls back to full.
 */

const tag = (over: Partial<TagChipTag> = {}): TagChipTag => ({
   name: 'NPC',
   icon: 'user',
   imageAssetHash: null,
   color: null,
   display: 'full',
   ...over,
});

afterEach(cleanup);

describe('TagChip', () => {
   it('full mode shows the label and a glyph', () => {
      const { container, getByText } = render(<TagChip tag={tag({ display: 'full' })} />);
      expect(getByText('NPC')).toBeTruthy();
      expect(container.querySelector('svg')).toBeTruthy();
   });

   it('label mode shows the label without a glyph', () => {
      const { container, getByText } = render(<TagChip tag={tag({ display: 'label' })} />);
      expect(getByText('NPC')).toBeTruthy();
      expect(container.querySelector('svg')).toBeNull();
   });

   it('icon mode renders the glyph and no inline label', () => {
      const { container, queryByText } = render(<TagChip tag={tag({ display: 'icon' })} />);
      expect(container.querySelector('svg')).toBeTruthy();
      // The name lives in the (portalled, hover-gated) tooltip, never inline.
      expect(queryByText('NPC')).toBeNull();
   });

   it('fills the chip with the accent color when set', () => {
      const { container } = render(<TagChip tag={tag({ color: '#3366ff' })} />);
      const pill = container.firstElementChild as HTMLElement;
      expect(pill.style.backgroundColor).not.toBe('');
   });

   it('falls back to full for a missing display', () => {
      const raw = { name: 'NPC', icon: 'user', imageAssetHash: null, color: null } as unknown as TagChipTag;
      const { container, getByText } = render(<TagChip tag={raw} />);
      expect(getByText('NPC')).toBeTruthy();
      expect(container.querySelector('svg')).toBeTruthy();
   });
});
