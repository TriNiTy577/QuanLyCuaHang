import * as React from 'react';
import { cn } from '@/utils/cn';

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'outline';
}

const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'default', ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
          {
            'bg-primary-100 text-primary-800': variant === 'default',
            'bg-success-100 text-success-800': variant === 'success',
            'bg-warning-100 text-warning-800': variant === 'warning',
            'bg-danger-100 text-danger-800': variant === 'danger',
            'border border-border-color bg-transparent': variant === 'outline',
          },
          className
        )}
        {...props}
      />
    );
  }
);
Badge.displayName = 'Badge';

export { Badge };