import * as React from 'react';
import { cn } from '@/utils/cn';

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'text' | 'circular' | 'rectangular';
}

const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  ({ className, variant = 'text', ...props }, ref) => {
    const baseStyle = 'animate-pulse rounded bg-surface-200';
    const variants = {
      text: 'h-4 w-full max-w-[250px]',
      circular: 'h-10 w-10 rounded-full',
      rectangular: 'h-12 w-32 rounded-md',
    };

    return (
      <div
        ref={ref}
        className={cn(baseStyle, variants[variant], className)}
        {...props}
      />
    );
  }
);
Skeleton.displayName = 'Skeleton';

export { Skeleton };