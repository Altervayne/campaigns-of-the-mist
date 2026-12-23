// -- React Imports --
import React from 'react';

// -- Component Imports --
import { RenderGuard } from '@/components/molecules/RenderGuard';
import { CardPlaceholder } from '@/components/organisms/cards/CardPlaceholder';
import { resolveCardComponent } from '@/components/organisms/cards/resolveCardComponent';

// -- Type Imports --
import type { CardComponentProps } from '@/components/organisms/cards/resolveCardComponent';



/**
 * Draws a card as its real component, on every surface that shows one. A card with no renderer, or one that
 * throws, shows its placeholder instead and leaves the surface up.
 */
export const CardRenderer = React.memo(
   React.forwardRef<HTMLDivElement, CardComponentProps>((props, ref) => {
      const { card, isEditing } = props;
      const placeholder = <CardPlaceholder ref={ref} {...props} />;

      const ResolvedCard = resolveCardComponent(card.cardType, card.details?.game);
      if (!ResolvedCard) return placeholder;

      return (
         <RenderGuard retryOn={[card, isEditing]} fallback={placeholder}>
            {/* `react-hooks/static-components` flags rendering a component held in a
                local binding, assuming it was created during render (which would
                reset its state on every render). That is a FALSE POSITIVE here:
                resolveCardComponent returns one of the stable, module-level card
                organisms - it never constructs a component - so the resolved type is
                referentially stable across renders and carries no state-reset risk.
                If a future React Compiler version learns to see through this
                indirection, remove the disable. */}
            {/* eslint-disable-next-line react-hooks/static-components */}
            <ResolvedCard ref={ref} {...props} />
         </RenderGuard>
      );
   })
);
CardRenderer.displayName = 'CardRenderer';
