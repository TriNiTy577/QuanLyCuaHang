import * as React from 'react';
import { cn } from '@/utils/cn';
import { AlertCircleIcon, CheckCircleIcon, AlertTriangleIcon, InfoIcon } from 'lucide-react';

interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info';
}

const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  ({ className, variant = 'default', ...props }, ref) => {
    const iconMap = {
      default: <AlertCircleIcon className="h-4 w-4" />,
      success: <CheckCircleIcon className="h-4 w-4" />,
      error: <AlertCircleIcon className="h-4 w-4" />,
      warning: <AlertTriangleIcon className="h-4 w-4" />,
      info: <InfoIcon className="h-4 w-4" />,
    };

    const styles = {
      default: 'border-surface-200 bg-surface-50 text-surface-800',
      success: 'border-success-200 bg-success-50 text-success-800',
      error: 'border-danger-200 bg-danger-50 text-danger-800',
      warning: 'border-warning-200 bg-warning-50 text-warning-800',
      info: 'border-primary-200 bg-primary-50 text-primary-800',
    };

    return (
      <div
        ref={ref}
        role="alert"
        className={cn(
          'relative w-full rounded-lg border p-4 [&>svg]:absolute [&>svg]:left-4 [&>svg]:top-4 [&>svg]:text-current [&>div]:ms-10',
          styles[variant],
          className
        )}
        {...props}
      >
        {iconMap[variant]}
        <div className="text-sm">{props.children}</div>
      </div>
    );
  }
);
Alert.displayName = 'Alert';

export { Alert };