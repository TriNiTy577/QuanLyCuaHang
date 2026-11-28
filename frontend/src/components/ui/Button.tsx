import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/utils/cn';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'danger' | 'success' | 'outline' | 'secondary' | 'ghost' | 'link';
  size?: 'default' | 'sm' | 'lg' | 'icon';
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className: _className, variant = 'default', size = 'default', asChild = false, loading = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        disabled={loading || props.disabled}
        className={cn(
          'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
          {
            // default size
            'bg-primary-600 text-white hover:bg-primary-700 h-10 px-4 py-2': variant === 'default' && size === 'default',
            'bg-danger-600 text-white hover:bg-danger-700 h-10 px-4 py-2': (variant === 'destructive' || variant === 'danger') && size === 'default',
            'bg-success-600 text-white hover:bg-success-700 h-10 px-4 py-2': variant === 'success' && size === 'default',
            'border border-border-color bg-white hover:bg-surface-50 h-10 px-4 py-2': variant === 'outline' && size === 'default',
            'bg-surface-100 text-surface-900 hover:bg-surface-200 h-10 px-4 py-2': variant === 'secondary' && size === 'default',
            'hover:bg-surface-100 h-10 px-4 py-2': variant === 'ghost' && size === 'default',
            'text-primary-600 underline-offset-4 hover:underline h-10 px-4 py-2': variant === 'link' && size === 'default',
            // sm size
            'bg-primary-600 text-white hover:bg-primary-700 h-9 px-3 text-xs': variant === 'default' && size === 'sm',
            'bg-danger-600 text-white hover:bg-danger-700 h-9 px-3 text-xs': (variant === 'destructive' || variant === 'danger') && size === 'sm',
            'bg-success-600 text-white hover:bg-success-700 h-9 px-3 text-xs': variant === 'success' && size === 'sm',
            'border border-border-color bg-white hover:bg-surface-50 h-9 px-3 text-xs': variant === 'outline' && size === 'sm',
            'bg-surface-100 text-surface-900 hover:bg-surface-200 h-9 px-3 text-xs': variant === 'secondary' && size === 'sm',
            'hover:bg-surface-100 h-9 px-3 text-xs': variant === 'ghost' && size === 'sm',
            'text-primary-600 underline-offset-4 hover:underline h-9 px-3 text-xs': variant === 'link' && size === 'sm',
            // lg size
            'bg-primary-600 text-white hover:bg-primary-700 h-11 px-8 text-base': variant === 'default' && size === 'lg',
            'bg-danger-600 text-white hover:bg-danger-700 h-11 px-8 text-base': (variant === 'destructive' || variant === 'danger') && size === 'lg',
            'bg-success-600 text-white hover:bg-success-700 h-11 px-8 text-base': variant === 'success' && size === 'lg',
            'border border-border-color bg-white hover:bg-surface-50 h-11 px-8 text-base': variant === 'outline' && size === 'lg',
            'bg-surface-100 text-surface-900 hover:bg-surface-200 h-11 px-8 text-base': variant === 'secondary' && size === 'lg',
            'hover:bg-surface-100 h-11 px-8 text-base': variant === 'ghost' && size === 'lg',
            'text-primary-600 underline-offset-4 hover:underline h-11 px-8 text-base': variant === 'link' && size === 'lg',
            // icon size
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