// @vitest-environment jsdom

// -- Testing Imports --
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// -- React Imports --
import { useState } from 'react';

// -- Component Imports --
import { RenderGuard } from './RenderGuard';

/* The guard is invisible while its children draw, and gives them another try only when their data changes. */

const attempts = vi.fn();

function Child({ data }: { data: { broken: boolean } }) {
   const [count, setCount] = useState(0);
   attempts();
   if (data.broken) throw new Error('broken');
   return <button onClick={() => setCount(count + 1)}>{`count ${count}`}</button>;
}
const guarded = (data: { broken: boolean }, onError?: () => void) => (
   <RenderGuard retryOn={[data]} fallback={<p>fallback</p>} onError={onError}><Child data={data} /></RenderGuard>
);

beforeEach(() => {
   attempts.mockClear();
   vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
   cleanup();
   vi.restoreAllMocks();
});

describe('RenderGuard', () => {
   it('adds no element around its children and keeps their state when the data changes', () => {
      const { container, rerender } = render(guarded({ broken: false }));
      fireEvent.click(screen.getByText('count 0'));
      const button = screen.getByText('count 1');
      rerender(guarded({ broken: false }));
      expect(container.innerHTML).toBe('<button>count 1</button>');
      expect(container.firstChild).toBe(button);
   });

   it('shows the fallback, reports the error, and does not try again on the same data', () => {
      const broken = { broken: true };
      const onError = vi.fn();
      const { rerender } = render(guarded(broken, onError));
      expect(screen.getByText('fallback')).toBeTruthy();
      expect(onError).toHaveBeenCalledTimes(1);

      const tried = attempts.mock.calls.length;
      rerender(guarded(broken, onError));
      expect(attempts.mock.calls.length).toBe(tried);
   });

   it('draws the children again once the data changes', () => {
      const { rerender } = render(guarded({ broken: true }));
      rerender(guarded({ broken: false }));
      expect(screen.getByText('count 0')).toBeTruthy();
      expect(screen.queryByText('fallback')).toBeNull();
   });
});
