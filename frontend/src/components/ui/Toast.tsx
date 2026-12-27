import * as React from 'react';
import * as ToastPrimitive from '@radix-ui/react-toast';
import { CheckCircleIcon, AlertCircleIcon, AlertTriangleIcon, InfoIcon, XIcon } from 'lucide-react';
import { cn } from '@/utils/cn';

interface ToastItem {
  id: string;
  title: string;
  description: string;
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info';
  open: boolean;
}

interface ToastContextValue {
  toasts: ToastItem[];
  toast: (props: { title: string; description: string; variant?: 'default' | 'success' | 'error' | 'warning' | 'info' }) => void;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export { ToastContext };

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const toast = React.useCallback(
    ({ title, description, variant = 'default' }: { title: string; description: string; variant?: 'default' | 'success' | 'error' | 'warning' | 'info' }) => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, title, description, variant, open: true }]);

      setTimeout(() => {
        setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: false } : t)));
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 300);
      }, variant === 'success' ? 3200 : 5000);
    },
    []
  );

  const dismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, open: false } : t)));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      <ToastPrimitive.Provider>
        {children}
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
};

const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Viewport>
>(({ className, ...props }, ref) => (
  <ToastPrimitive.Viewport
    ref={ref}
    className={cn(
      'pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 z-[100] flex max-h-screen w-full max-w-[420px] flex-col gap-2 p-2',
      className
    )}
    {...props}
  />
));
ToastViewport.displayName = ToastPrimitive.Viewport.displayName;

interface ToastProps extends React.ComponentPropsWithoutRef<typeof ToastPrimitive.Root> {
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info';
}

const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Root>,
  ToastProps
>(({ className, variant = 'default', children, ...props }, ref) => {
  const iconMap = {
    default: null,
    success: <CheckCircleIcon className="h-5 w-5 text-success-600" />,
    error: <AlertCircleIcon className="h-5 w-5 text-danger-600" />,
    warning: <AlertTriangleIcon className="h-5 w-5 text-warning-600" />,
    info: <InfoIcon className="h-5 w-5 text-primary-600" />,
  };

  const bgMap = {
    default: 'bg-surface-900 text-white',
    success: 'bg-success-50 text-success-900 border-success-200',
    error: 'bg-danger-50 text-danger-900 border-danger-200',
    warning: 'bg-warning-50 text-warning-900 border-warning-200',
    info: 'bg-primary-50 text-primary-900 border-primary-200',
  };

  return (
    <ToastPrimitive.Root
      ref={ref}
      className={cn(
        'group pointer-events-auto relative flex w-full items-center justify-between space-x-4 overflow-hidden rounded-md border px-3 py-2 pr-8 shadow-md transition-all data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-top-full',
        bgMap[variant],
        className
      )}
      {...props}
    >
      <div className="flex items-center gap-3">
        {iconMap[variant]}
        {children}
      </div>
      <ToastPrimitive.Close aria-label="Đóng thông báo" className="flex-shrink-0 rounded-md p-1 transition-opacity hover:bg-surface-200 focus:outline-none focus:ring-2 focus:ring-surface-400 group-hover:opacity-100">
        <XIcon className="h-4 w-4" />
      </ToastPrimitive.Close>
    </ToastPrimitive.Root>
  );
});
Toast.displayName = ToastPrimitive.Root.displayName;

const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Title>
>(({ className, ...props }, ref) => (
  <ToastPrimitive.Title
    ref={ref}
    className={cn('text-sm font-semibold', className)}
    {...props}
  />
));
ToastTitle.displayName = ToastPrimitive.Title.displayName;

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitive.Description
    ref={ref}
    className={cn('text-sm opacity-90', className)}
    {...props}
  />
));
ToastDescription.displayName = ToastPrimitive.Description.displayName;

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Close>
>(({ className, ...props }, ref) => (
  <ToastPrimitive.Close
    ref={ref}
    className={cn('flex-shrink-0 rounded-md p-1 transition-opacity', className)}
    {...props}
  />
));
ToastClose.displayName = ToastPrimitive.Close.displayName;

type ToastActionElement = React.ReactElement<typeof ToastAction>;

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitive.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitive.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitive.Action
    ref={ref}
    className={cn(
      'inline-flex h-8 shrink-0 items-center justify-center rounded-md border bg-transparent px-3 text-sm font-medium ring-offset-white transition-colors hover:bg-surface-100 focus:outline-none focus:ring-2 focus:ring-surface-400 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 group-[.toast-success]:border-success-300 group-[.toast-success]:text-success-700 group-[.toast-success]:hover:bg-success-100 group-[.toast-error]:border-danger-300 group-[.toast-error]:text-danger-700 group-[.toast-error]:hover:bg-danger-100 group-[.toast-warning]:border-warning-300 group-[.toast-warning]:text-warning-700 group-[.toast-warning]:hover:bg-warning-100 group-[.toast-info]:border-primary-300 group-[.toast-info]:text-primary-700 group-[.toast-info]:hover:bg-primary-100',
      className
    )}
    {...props}
  />
));
ToastAction.displayName = ToastPrimitive.Action.displayName;

export const Toaster = () => {
  const context = React.useContext(ToastContext);
  if (!context) return null;

  const { toasts, dismiss } = context;

  return (
    <>
      {toasts.map(({ id, title, description, variant, open }) => (
        <Toast
          key={id}
          variant={variant}
          open={open}
          onOpenChange={(isOpen) => {
            if (!isOpen) dismiss(id);
          }}
        >
          <div className="grid gap-1">
            {title && <ToastTitle>{title}</ToastTitle>}
            {description && <ToastDescription>{description}</ToastDescription>}
          </div>
        </Toast>
      ))}
      <ToastViewport />
    </>
  );
};

export {
  type ToastProps,
  type ToastActionElement,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
};

// Hook to use toast in components
export const useToast = () => {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};
