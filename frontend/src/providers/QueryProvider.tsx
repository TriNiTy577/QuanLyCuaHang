import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import {
  hydrateQueryClientFromStorage,
  attachQueryCachePersister,
} from '@/utils/clientCache';

export const QueryProvider = ({ children }: { children: ReactNode }) => {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 1000 * 60 * 5, // 5 phút cho dữ liệu danh mục / tra cứu
          gcTime: 1000 * 60 * 30, // Giữ cache bộ nhớ 30 phút
          retry: 1,
          refetchOnWindowFocus: false,
        },
      },
    });
    hydrateQueryClientFromStorage(client);
    return client;
  });

  useEffect(() => {
    const unsubscribe = attachQueryCachePersister(queryClient);
    return () => unsubscribe();
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
};
