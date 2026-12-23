// -- React Imports --
import { Component } from 'react';

// -- Type Imports --
import type { ReactNode } from 'react';

interface RenderGuardProps {
   /** What the children are drawn from. After a failure they are drawn again once any entry changes. */
   retryOn: readonly unknown[];
   /** Shown in place of children that failed to draw. */
   fallback: ReactNode;
   onError?: () => void;
   children: ReactNode;
}

interface RenderGuardState {
   retryOn: readonly unknown[];
   hasFailed: boolean;
}

/**
 * Holds a render error to the children it wraps: the fallback takes their place and everything around stays
 * up. Adds no element of its own, so the children's DOM, state and refs are as they would be without it.
 */
export class RenderGuard extends Component<RenderGuardProps, RenderGuardState> {
   state: RenderGuardState = { retryOn: this.props.retryOn, hasFailed: false };

   static getDerivedStateFromError(): Partial<RenderGuardState> {
      return { hasFailed: true };
   }

   static getDerivedStateFromProps({ retryOn }: RenderGuardProps, state: RenderGuardState): RenderGuardState | null {
      if (retryOn.every((entry, index) => Object.is(entry, state.retryOn[index]))) return null;
      return { retryOn, hasFailed: false };
   }

   componentDidCatch(): void {
      this.props.onError?.();
   }

   render(): ReactNode {
      return this.state.hasFailed ? this.props.fallback : this.props.children;
   }
}
