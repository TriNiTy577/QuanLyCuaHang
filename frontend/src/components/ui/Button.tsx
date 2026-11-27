import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/utils/cn';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className: _className, variant = 'default', size = 'default', asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(
          'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
          {
            'bg-primary-600 text-white hover:bg-primary-700 h-10 px-4 py-2': variant === 'default' && size === 'default',
            'bg-transparent hover:bg-surface-100 h-10 px-4 py-2': variant === 'outline' && size === 'default',
            'bg-surface-100 text-surface-900 hover:bg-surface-200 h-10 px-4 py-2': variant === 'secondary' && size === 'default',
            'bg-danger-600 text-white hover:bg-danger-700 h-10 px-4 py-2': variant === 'destructive' && size === 'default',
            'hover:bg-surface-100 h-10 px-4 py-2': variant === 'ghost' && size === 'default',
            'text-primary-600 underline-offset-4 hover:underline h-10 px-4 py-2': variant === 'link' && size === 'default',
            'h-9 px-3 text-xs': size === 'sm',
            'h-11 px-8 text-base': size === 'lg',
            'h-10 w-10': size === 'icon',
          }
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };