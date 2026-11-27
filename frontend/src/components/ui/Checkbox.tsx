import React from 'react';
import { cn } from '@/utils/cn';
import { CheckIcon } from 'lucide-react';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, checked, onCheckedChange, ...props }, ref) => {
    return (
      <div className="relative inline-flex items-center">
        <input
          type="checkbox"
          ref={ref}
          checked={checked}
          onChange={(e) => onCheckedChange?.(e.target.checked)}
          className="peer sr-only"
          {...props}
        />
        <div
          className={cn(
            'h-4 w-4 rounded border border-border-color bg-white flex items-center justify-center transition-colors',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2',
            'peer-checked:bg-primary-600 peer-checked:border-primary-600 peer-checked:text-white',
            'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
            className
          )}
        >
          {checked && <CheckIcon className="h-3 w-3 stroke-[3]" />}
        </div>
      </div>
    );
  }
);

Checkbox.displayName = 'Checkbox';
