import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

/**
 * Chiến lược phân tầng cache Frontend (React Query):
 * - STATIC: Danh mục, cấu hình ít đổi (5 phút)
 * - STANDARD: Danh sách SKU, báo cáo (1 phút)
 * - REALTIME: Ca hiện tại, tồn kho tức thời, ngoại lệ QR (15 giây)
 */
export const CACHE_TIERS = {
  STATIC: 1000 * 60 * 5,
  STANDARD: 1000 * 60,
  REALTIME: 1000 * 15,
} as const;

export const QueryProvider = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(
    () => {
      const client = new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: CACHE_TIERS.STANDARD,
            gcTime: 1000 * 60 * 15,
            retry: 1,
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
          },
        },
      });
      client.setQueryDefaults(['categories'], { staleTime: CACHE_TIERS.STATIC });
      for (const prefix of ['inventory', 'qr-exceptions', 'shifts', 'orders', 'alerts', 'dashboard-summary']) {
        client.setQueryDefaults([prefix], { staleTime: CACHE_TIERS.REALTIME });
      }
      return client;
    }
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
};