import * as React from 'react';
import type { VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { iconButtonVariants } from '@/components/ui/buttonVariants';
import { motion, type HTMLMotionProps } from 'framer-motion';

export interface IconButtonProps
   extends HTMLMotionProps<'button'>,
      VariantProps<typeof iconButtonVariants> {}

const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
   ({ className, variant, size, ...props }, ref) => {
      return (
            <motion.button layout className={cn(iconButtonVariants({ variant, size, className }))}
               ref={ref}
               {...props}
            />
      );
   }
);
IconButton.displayName = 'IconButton';

export { IconButton };