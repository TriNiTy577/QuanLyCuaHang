import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/Card';

interface AuthLayoutProps {
  children: ReactNode;
}

export const AuthLayout = ({ children }: AuthLayoutProps) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <Card className="w-full max-w-[420px] border-surface-200 rounded-xl shadow-card">
        <CardContent className="p-8">{children}</CardContent>
      </Card>
    </div>
  );
};