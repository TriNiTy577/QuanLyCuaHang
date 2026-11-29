import {
  useQuery,
  type UseQueryOptions,
} from '@tanstack/react-query';
import apiClient from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import {
  transformBackendInventoryItem,
  transformPaginatedResponse,
} from '@/api/transformers';
import type {
  InventoryItem,
  PaginatedResponse,
} from '@/types/api';

// ============================================================================
// API Functions
// ============================================================================

export const inventoryApi = {
  /**
   * Get paginated inventory list with batch details
   */
  async getInventory(q = '', page = 1, size = 50): Promise<PaginatedResponse<InventoryItem>> {
    const { data } = await apiClient.get(ENDPOINTS.INVENTORY.LIST, {
      params: { q, page, size },
    });
    return transformPaginatedResponse(data, transformBackendInventoryItem);
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const inventoryQueryKeys = {
  all: ['inventory'] as const,
  lists: () => [...inventoryQueryKeys.all, 'list'] as const,
  list: (q: string, page: number, size: number) =>
    [...inventoryQueryKeys.lists(), { q, page, size }] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

/**
 * Hook to fetch paginated inventory list with batch details
 */
export const useInventory = (
  q = '',
  page = 1,
  size = 50,
  options?: Omit<UseQueryOptions<PaginatedResponse<InventoryItem>, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: inventoryQueryKeys.list(q, page, size),
    queryFn: () => inventoryApi.getInventory(q, page, size),
    ...options,
  });
};