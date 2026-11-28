import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/Card';

interface AuthLayoutProps {
  children: ReactNode;
}

export const AuthLayout = ({ children }: AuthLayoutProps) => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-50 px-4">
      <Card className="w-full max-w-[420px] border border-gray-200/80 rounded-2xl shadow-sm">
        <CardContent className="p-8">{children}</CardContent>
      </Card>
    </div>
  );
};