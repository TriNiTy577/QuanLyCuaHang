import { Navigate, useNavigate } from 'react-router';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';

interface ForbiddenPageProps {
  allowedRoles?: string[];
}

const getRoleBasedFallback = (roles: string[]): string => {
  if (roles.includes('OWNER')) return '/dashboard';
  if (roles.includes('CASHIER')) return '/pos';
  if (roles.includes('WAREHOUSE')) return '/goods-receipts';
  return '/login';
};

export const ForbiddenPage = ({ allowedRoles: _allowedRoles }: ForbiddenPageProps) => {
  const { isAuthenticated, user } = useAuthStore();
  const navigate = useNavigate();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const defaultRoute = getRoleBasedFallback(user?.roles ?? []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4 py-12">
      <div className="bg-white rounded-lg p-8 max-w-md w-full shadow-lg">
        <div className="text-center mb-6">
          <svg
            className="w-12 h-12 mx-auto text-danger-500 mb-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
            />
          </svg>
          <h2 className="text-xl font-bold text-gray-900">
            Không có quyền thực hiện thao tác này
          </h2>
        </div>
        <p className="text-gray-500 text-center mb-8">
          Bạn không có quyền truy cập trang này. Vui lòng quay lại trang chính.
        </p>
        <Button
          onClick={() => navigate(defaultRoute, { replace: true })}
          className="w-full"
        >
          Quay lại trang chính
        </Button>
      </div>
    </div>
  );
};