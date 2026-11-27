import React, { createContext, useContext } from 'react';
import { cn } from '@/utils/cn';

interface RadioGroupContextType {
  value?: string;
  onValueChange?: (value: string) => void;
  name?: string;
}

const RadioGroupContext = createContext<RadioGroupContextType>({});

export interface RadioGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: string;
  onValueChange?: (value: string) => void;
  name?: string;
}

export const RadioGroup = React.forwardRef<HTMLDivElement, RadioGroupProps>(
  ({ className, value, onValueChange, children, ...props }, ref) => {
    return (
      <RadioGroupContext.Provider value={{ value, onValueChange }}>
        <div ref={ref} className={cn('space-y-2', className)} role="radiogroup" {...props}>
          {children}
        </div>
      </RadioGroupContext.Provider>
    );
  }
);
RadioGroup.displayName = 'RadioGroup';

export interface RadioGroupItemProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  value: string;
}

export const RadioGroupItem = React.forwardRef<HTMLInputElement, RadioGroupItemProps>(
  ({ className, value, id, ...props }, ref) => {
    const context = useContext(RadioGroupContext);
    const checked = context.value === value;

    return (
      <div className="relative inline-flex items-center">
        <input
          type="radio"
          ref={ref}
          id={id}
          value={value}
          checked={checked}
          onChange={() => context.onValueChange?.(value)}
          className="peer sr-only"
          {...props}
        />
        <div
          className={cn(
            'h-4 w-4 rounded-full border border-border-color bg-white flex items-center justify-center transition-colors',
            'peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2',
            'peer-checked:border-primary-600',
            'peer-disabled:cursor-not-allowed peer-disabled:opacity-50',
            className
          )}
        >
          {checked && <div className="h-2 w-2 rounded-full bg-primary-600" />}
        </div>
      </div>
    );
  }
);
RadioGroupItem.displayName = 'RadioGroupItem';
