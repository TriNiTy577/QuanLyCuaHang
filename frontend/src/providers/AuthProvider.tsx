import { useEffect } from 'react';
import { useAuthStore } from '@/stores/authStore';
import { apiClient } from '@/api/client';
import { transformBackendUser } from '@/api/transformers';
import type { BackendUser } from '@/types/api';

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { setUser, setLoading } = useAuthStore();

  useEffect(() => {
    const initAuth = async () => {
      try {
        // Try to get current user from backend
        const response = await apiClient.get<BackendUser>('/auth/me');
        if (response.data) {
          setUser(transformBackendUser(response.data));
        } else {
          setUser(null);
        }
      } catch {
        // Not authenticated or error - user stays null
        setUser(null);
      } finally {
        setLoading(false);
      }
    };

    initAuth();
  }, [setUser, setLoading]);

  // If still loading, don't render children yet (or show loading)
  if (useAuthStore.getState().isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return <>{children}</>;
};