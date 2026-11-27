import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { useNavigate } from 'react-router';
import { apiClient } from '@/api/client';
import { transformBackendUser } from '@/api/transformers';
import { useAuthStore } from '@/stores/authStore';
import type { BackendUser } from '@/types/api';
import * as z from 'zod';

const loginSchema = z.object({
  username: z.string().min(1, 'Tên đăng nhập là bắt buộc'),
  password: z.string().min(1, 'Mật khẩu là bắt buộc'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export const LoginForm = () => {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [showError, setShowError] = useState<boolean | string>(false);
  const navigate = useNavigate();
  const { setUser } = useAuthStore();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    mode: 'onSubmit',
  });

  const getDefaultRoute = (roles: string[]): string => {
    if (roles.includes('CASHIER')) return '/pos';
    if (roles.includes('WAREHOUSE')) return '/goods-receipts';
    return '/dashboard'; // OWNER or fallback
  };

  const onSubmit = async (data: LoginFormValues) => {
    setShowError(false);
    try {
      const response = await apiClient.post<BackendUser>('/auth/login', {
        username: data.username,
        password: data.password,
      });
      const user = transformBackendUser(response.data);
      setUser(user);
      const defaultRoute = getDefaultRoute(user.roles);
      navigate(defaultRoute, { replace: true });
    } catch (err: unknown) {
      if (err instanceof Error) {
        // Check for backend error code (e.g., BAD_CREDENTIALS)
        const errorCode = (err as Error & { code?: string }).code;
        if (errorCode === 'BAD_CREDENTIALS') {
          setShowError('Sai tên đăng nhập hoặc mật khẩu');
        } else if (errorCode === 'ACCOUNT_LOCKED') {
          setShowError('Tài khoản đã bị khóa');
        } else {
          const message = err.message;
          setShowError(message ?? 'Đăng nhập thất bại');
        }
      } else {
        setShowError('Đăng nhập thất bại');
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-6"
      autoCapitalize="off"
      autoComplete="username"
    >
      <CardHeader className="text-center">
        <CardTitle className="text-2xl font-bold text-primary-600">TapHoa</CardTitle>
        <CardDescription>Đăng nhập để tiếp tục</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {showError && typeof showError === 'string' && (
          <Alert variant="error" className="text-sm">
            {showError}
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="username">Tên đăng nhập</Label>
          <Input
            id="username"
            {...register('username')}
            placeholder="Nhập tên đăng nhập"
            autoComplete="username"
            autoFocus
            type={isPasswordVisible ? 'text' : 'password'}
            style={{ borderColor: (showError && errors.username) ? 'red' : undefined }}
          />
          {errors.username && (
            <p className="text-sm text-red-600">{errors.username.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Mật khẩu</Label>
          <Input
            id="password"
            {...register('password')}
            placeholder="Nhập mật khẩu"
            autoComplete="current-password"
            type={isPasswordVisible ? 'text' : 'password'}
            style={{ borderColor: (showError && errors.password) ? 'red' : undefined }}
          />
          {errors.password && (
            <p className="text-sm text-red-600">{errors.password.message}</p>
          )}
          <div className="flex items-center justify-end mt-1">
            <button
              type="button"
              onClick={() => setIsPasswordVisible(!isPasswordVisible)}
              className="text-sm text-primary-600 hover:underline"
            >
              {isPasswordVisible ? 'Làm ẩn' : 'Hiện'}
            </button>
          </div>
        </div>

        <Button type="submit" className="w-full">
          Đăng nhập
        </Button>
      </CardContent>
    </form>
  );
};