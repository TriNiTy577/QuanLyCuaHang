import { AuthLayout } from '@/layouts/AuthLayout';
import { LoginForm } from '@/pages/auth/LoginForm';

export const LoginPage = () => {
  return (
    <AuthLayout>
      <LoginForm />
    </AuthLayout>
  );
};
