import {
  useQuery,
  useMutation,
  useQueryClient,
  type UseQueryOptions,
  type UseMutationOptions,
} from '@tanstack/react-query';
import apiClient from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import { transformBackendCategory, transformCategoryToBackend, type BackendCategory } from '@/api/transformers';
import type { Category } from '@/types/api';

// ============================================================================
// API Functions
// ============================================================================

export const categoriesApi = {
  /**
   * Get all categories
   * Backend returns: { items: [...], total: n }
   */
  async getCategories(): Promise<Category[]> {
    const { data } = await apiClient.get(ENDPOINTS.CATEGORIES.LIST);
    // Handle different response formats: array, {items, total}, or {data, total, ...}
    let items: BackendCategory[] = [];
    if (Array.isArray(data)) {
      items = data as BackendCategory[];
    } else if (data && typeof data === 'object') {
      if ('items' in data && Array.isArray(data.items)) {
        items = data.items as BackendCategory[];
      } else if ('data' in data && Array.isArray(data.data)) {
        items = data.data as BackendCategory[];
      }
    }
    return items.map(transformBackendCategory);
  },

  /**
   * Create a new category
   */
  async createCategory(payload: { name: string; min_stock_default?: number; near_expiry_days?: number }): Promise<Category> {
    // Convert snake_case from form to camelCase for transformer
    const camelPayload = {
      name: payload.name,
      minStockDefault: payload.min_stock_default,
      nearExpiryDays: payload.near_expiry_days,
    };
    const backendPayload = transformCategoryToBackend(camelPayload);
    const { data } = await apiClient.post(ENDPOINTS.CATEGORIES.CREATE, backendPayload);
    return transformBackendCategory(data);
  },

  /**
   * Update category
   */
  async updateCategory(id: number, payload: { name?: string; min_stock_default?: number; near_expiry_days?: number }): Promise<Category> {
    // Convert snake_case from form to camelCase for transformer
    const camelPayload: { name?: string; minStockDefault?: number; nearExpiryDays?: number } = {
      name: payload.name,
      minStockDefault: payload.min_stock_default,
      nearExpiryDays: payload.near_expiry_days,
    };
    const backendPayload = transformCategoryToBackend(camelPayload);
    const { data } = await apiClient.patch(ENDPOINTS.CATEGORIES.UPDATE(id), backendPayload);
    return transformBackendCategory(data);
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const categoriesQueryKeys = {
  all: ['categories'] as const,
  lists: () => [...categoriesQueryKeys.all, 'list'] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

/**
 * Hook to fetch all categories
 */
export const useCategories = (
  options?: Omit<UseQueryOptions<Category[], Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: categoriesQueryKeys.lists(),
    queryFn: () => categoriesApi.getCategories(),
    ...options,
  });
};

/**
 * Hook to create a new category
 */
export const useCreateCategory = (
  options?: UseMutationOptions<Category, Error, { name: string; min_stock_default?: number; near_expiry_days?: number }>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: categoriesApi.createCategory,
    onSuccess: () => {
      for (const key of ['categories', 'skus', 'inventory', 'alerts', 'dashboard-summary']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    ...options,
  });
};

/**
 * Hook to update an existing category
 */
export const useUpdateCategory = (
  options?: UseMutationOptions<Category, Error, { id: number; payload: { name?: string; min_stock_default?: number; near_expiry_days?: number } }>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => categoriesApi.updateCategory(id, payload),
    onSuccess: () => {
      for (const key of ['categories', 'skus', 'inventory', 'alerts', 'dashboard-summary']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    ...options,
  });
};
