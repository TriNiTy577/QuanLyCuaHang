import { Navigate, useLocation } from 'react-router';
import { useAuthStore } from '@/stores/authStore';
import { Skeleton } from '@/components/ui/Skeleton';

const getDefaultRoute = (roles: string[]): string => {
  if (roles.includes('CASHIER')) return '/pos';
  if (roles.includes('WAREHOUSE')) return '/goods-receipts';
  return '/dashboard'; // OWNER or fallback
};

export const RootRedirect = () => {
  const { isAuthenticated, isLoading, user } = useAuthStore();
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

  const defaultRoute = getDefaultRoute(user?.roles || []);
  return <Navigate to={defaultRoute} replace />;
};