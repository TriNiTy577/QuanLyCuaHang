import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuthStore } from '@/stores/authStore';
import { Skeleton } from '@/components/ui/Skeleton';

interface ProtectedRouteProps {
  allowedRoles?: string[];
  notAllowedComponent?: React.ReactNode;
}

export const ProtectedRoute = ({ allowedRoles, notAllowedComponent }: ProtectedRouteProps) => {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="space-y-4 w-64">
          <Skeleton variant="circular" className="mx-auto" />
          <Skeleton variant="text" className="h-6 w-3/4 mx-auto" />
          <Skeleton variant="text" className="h-4 w-full" />
          <Skeleton variant="text" className="h-4 w-5/6" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const hasAccess = user?.roles.some((role: string) => allowedRoles.includes(role));
    if (!hasAccess) {
      // Nếu có component không được phép, hiển thị nó; nếu không, redirect đến dashboard
      if (notAllowedComponent) {
        return notAllowedComponent;
      }
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <Outlet />;
};