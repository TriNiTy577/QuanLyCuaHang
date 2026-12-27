import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { useLocation, useNavigate } from 'react-router';
import { apiClient } from '@/api/client';
import { transformBackendUser } from '@/api/transformers';
import { useAuthStore } from '@/stores/authStore';
import type { BackendUser, Role } from '@/types/api';
import * as z from 'zod';
import { EyeIcon, EyeOffIcon, StoreIcon, UserIcon, LockIcon } from 'lucide-react';
import { Spinner } from '@/components/ui/Spinner';

const loginSchema = z.object({
  username: z.string().min(1, 'Tên đăng nhập là bắt buộc'),
  password: z.string().min(1, 'Mật khẩu là bắt buộc'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const canAccessPath = (pathname: string, roles: Role[]): boolean => {
  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/$/, '');

  const ownerOnlyPaths = [
    '/dashboard',
    '/users',
    '/categories',
    '/skus/create',
    '/skus/import',
    '/shifts/pending',
    '/qr-exceptions',
    '/reports',
    '/audit-logs',
  ];

  const warehouseOwnerPaths = [
    '/goods-receipts',
    '/label-reprints',
    '/stock-adjustments',
    '/alerts',
  ];

  if (normalizedPath === '/pos') return roles.includes('CASHIER');
  const cashierOwnerPaths = ['/pos/order', '/shifts'];
  const allRolesPaths = ['/inventory', '/skus'];

  if (ownerOnlyPaths.some((p) => normalizedPath === p || normalizedPath.startsWith(p + '/'))) {
    return roles.includes('OWNER');
  }
  if (normalizedPath.startsWith('/skus/') && normalizedPath !== '/skus') {
    return roles.includes('OWNER');
  }
  if (warehouseOwnerPaths.some((p) => normalizedPath === p || normalizedPath.startsWith(p + '/'))) {
    return roles.includes('WAREHOUSE') || roles.includes('OWNER');
  }
  if (cashierOwnerPaths.some((p) => normalizedPath === p || normalizedPath.startsWith(p + '/'))) {
    return roles.includes('CASHIER') || roles.includes('OWNER');
  }
  if (allRolesPaths.some((p) => normalizedPath === p || normalizedPath.startsWith(p + '/'))) {
    return roles.includes('OWNER') || roles.includes('CASHIER') || roles.includes('WAREHOUSE');
  }

  return false;
};

const getDefaultRoute = (roles: Role[]): string => {
  if (roles.includes('OWNER')) return '/dashboard';
  if (roles.includes('CASHIER')) return '/pos';
  if (roles.includes('WAREHOUSE')) return '/goods-receipts';
  return '/dashboard';
};

export const LoginForm = () => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showError, setShowError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuthStore();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onSubmit',
  });

  const onSubmit = async (data: LoginFormValues) => {
    setShowError(null);
    setIsSubmitting(true);
    try {
      const response = await apiClient.post<BackendUser>('/auth/login', {
        username: data.username,
        password: data.password,
      });
      const user = transformBackendUser(response.data);
      setUser(user);

      const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      const targetRoute =
        fromPath && fromPath !== '/login' && canAccessPath(fromPath, user.roles)
          ? fromPath
          : getDefaultRoute(user.roles);
      navigate(targetRoute, { replace: true });
    } catch (err: unknown) {
      if (err instanceof Error) {
        const errorCode = (err as Error & { code?: string }).code;
        if (errorCode === 'BAD_CREDENTIALS') {
          setShowError('Sai tên đăng nhập hoặc mật khẩu');
        } else if (errorCode === 'ACCOUNT_LOCKED') {
          setShowError('Tài khoản đã bị khóa');
        } else {
          setShowError(err.message ?? 'Đăng nhập thất bại');
        }
      } else {
        setShowError('Đăng nhập thất bại');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-6"
      autoCapitalize="off"
      autoComplete="username"
    >
      <CardHeader className="text-center pb-4">
        <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary-100 text-primary-600">
          <StoreIcon className="h-7 w-7" aria-hidden="true" />
        </div>
        <CardTitle className="text-2xl font-bold text-surface-900">TapHoa</CardTitle>
        <CardDescription className="text-surface-500">Đăng nhập để tiếp tục</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {showError && (
          <Alert variant="error" className="bg-danger-50 border-danger-200 text-danger-700">
            {showError}
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="username" className="text-sm font-medium text-surface-700">
            Tên đăng nhập
          </Label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-surface-400">
              <UserIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <Input
              id="username"
              {...register('username')}
              placeholder="Nhập tên đăng nhập"
              autoComplete="username"
              autoFocus
              className="pl-10 h-11 text-base w-full"
              error={errors.username ? true : undefined}
            />
          </div>
          {errors.username && (
            <p className="text-sm text-danger-600" role="alert">
              {errors.username.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password" className="text-sm font-medium text-surface-700">
            Mật khẩu
          </Label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-surface-400">
              <LockIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <Input
              id="password"
              {...register('password')}
              placeholder="Nhập mật khẩu"
              autoComplete="current-password"
              type={isPasswordVisible ? 'text' : 'password'}
              className="pl-10 pr-11 h-11 text-base w-full"
              error={errors.password ? true : undefined}
            />
            <button
              type="button"
              onClick={() => setIsPasswordVisible(!isPasswordVisible)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-surface-400 hover:text-surface-600 transition-colors"
              aria-label={isPasswordVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={isPasswordVisible}
            >
              {isPasswordVisible ? (
                <EyeOffIcon className="h-5 w-5" aria-hidden="true" />
              ) : (
                <EyeIcon className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-sm text-danger-600" role="alert">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            size="lg"
            loading={isSubmitting}
            className="w-full h-11 text-base font-semibold"
          >
            {isSubmitting ? (
              <>
                <Spinner size="sm" className="h-5 w-5" />
                <span>Đang đăng nhập...</span>
              </>
            ) : (
              'Đăng nhập'
            )}
          </Button>
        </div>
      </CardContent>
    </form>
  );
};