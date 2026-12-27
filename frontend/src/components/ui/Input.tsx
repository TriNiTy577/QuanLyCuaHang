import * as React from 'react';
import { cn } from '@/utils/cn';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string | boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, error, ...props }, ref) => {
    return (
      <input
        type={type}
        aria-invalid={error ? true : undefined}
        className={cn(
          'flex h-10 w-full rounded-md border border-border-color bg-white px-3 py-2 text-sm placeholder:text-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 aria-[invalid=true]:border-danger-600 aria-[invalid=true]:focus:ring-danger-500/20 disabled:cursor-not-allowed disabled:opacity-50',
          error && 'border-danger-500 focus:border-danger-600 focus:ring-danger-500/20',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };