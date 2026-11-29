import {
  useQuery,
  useMutation,
  useQueryClient,
  type UseQueryOptions,
  type UseMutationOptions,
} from '@tanstack/react-query';
import apiClient from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import {
  transformBackendGoodsReceipt,
  transformPaginatedResponse,
  transformGoodsReceiptToBackend,
  transformUpdateGoodsReceiptToBackend,
} from '@/api/transformers';
import type {
  GoodsReceipt,
  PaginatedResponse,
  CreateGoodsReceiptRequest,
  UpdateGoodsReceiptRequest,
} from '@/types/api';
import { inventoryQueryKeys } from '@/api/inventory';
import { skusQueryKeys } from '@/api/skus';

// ============================================================================
// API Functions
// ============================================================================

export const goodsReceiptsApi = {
  /**
   * Get paginated list of goods receipts
   */
  async getGoodsReceipts(page = 1, size = 20): Promise<PaginatedResponse<GoodsReceipt>> {
    const { data } = await apiClient.get(ENDPOINTS.GOODS_RECEIPTS.LIST, {
      params: { page, size },
    });
    return transformPaginatedResponse(data, transformBackendGoodsReceipt);
  },

  /**
   * Get goods receipt by ID
   */
  async getGoodsReceiptById(id: number): Promise<GoodsReceipt> {
    const { data } = await apiClient.get(ENDPOINTS.GOODS_RECEIPTS.GET(id));
    return transformBackendGoodsReceipt(data);
  },

  /**
   * Create a new goods receipt (DRAFT)
   */
  async createGoodsReceipt(payload: CreateGoodsReceiptRequest): Promise<GoodsReceipt> {
    const backendPayload = transformGoodsReceiptToBackend(payload);
    const { data } = await apiClient.post(ENDPOINTS.GOODS_RECEIPTS.CREATE, backendPayload);
    return transformBackendGoodsReceipt(data);
  },

  /**
   * Update an existing goods receipt (DRAFT only)
   */
  async updateGoodsReceipt(id: number, payload: UpdateGoodsReceiptRequest): Promise<GoodsReceipt> {
    const backendPayload = transformUpdateGoodsReceiptToBackend(payload);
    const { data } = await apiClient.patch(ENDPOINTS.GOODS_RECEIPTS.UPDATE(id), backendPayload);
    return transformBackendGoodsReceipt(data);
  },

  /**
   * Confirm a goods receipt (DRAFT -> CONFIRMED)
   */
  async confirmGoodsReceipt(id: number): Promise<GoodsReceipt> {
    const { data } = await apiClient.post(ENDPOINTS.GOODS_RECEIPTS.CONFIRM(id));
    return transformBackendGoodsReceipt(data);
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const goodsReceiptsQueryKeys = {
  all: ['goodsReceipts'] as const,
  lists: () => [...goodsReceiptsQueryKeys.all, 'list'] as const,
  list: (page: number, size: number) => [...goodsReceiptsQueryKeys.lists(), { page, size }] as const,
  detail: (id: number) => [...goodsReceiptsQueryKeys.all, 'detail', id] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

/**
 * Hook to fetch paginated goods receipts list
 * Backend only supports page/size params, so filtering is done client-side
 * searchTerm and statusFilter are added to queryKey for cache separation when filters change
 */
export const useGoodsReceipts = (
  page = 1,
  size = 20,
  searchTerm = '',
  statusFilter: 'ALL' | 'DRAFT' | 'CONFIRMED' = 'ALL',
  options?: Omit<UseQueryOptions<PaginatedResponse<GoodsReceipt>, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: [...goodsReceiptsQueryKeys.list(page, size), { searchTerm, statusFilter }],
    queryFn: () => goodsReceiptsApi.getGoodsReceipts(page, size),
    ...options,
  });
};

/**
 * Hook to fetch a single goods receipt by ID
 */
export const useGoodsReceipt = (
  id: number,
  options?: Omit<UseQueryOptions<GoodsReceipt, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: goodsReceiptsQueryKeys.detail(id),
    queryFn: () => goodsReceiptsApi.getGoodsReceiptById(id),
    enabled: !!id,
    ...options,
  });
};

/**
 * Hook to create a new goods receipt
 */
export const useCreateGoodsReceipt = (
  options?: UseMutationOptions<GoodsReceipt, Error, CreateGoodsReceiptRequest>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: goodsReceiptsApi.createGoodsReceipt,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: goodsReceiptsQueryKeys.lists() });
    },
    ...options,
  });
};

/**
 * Hook to update an existing goods receipt
 */
export const useUpdateGoodsReceipt = (
  options?: UseMutationOptions<GoodsReceipt, Error, { id: number; payload: UpdateGoodsReceiptRequest }>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => goodsReceiptsApi.updateGoodsReceipt(id, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: goodsReceiptsQueryKeys.lists() });
      queryClient.setQueryData(goodsReceiptsQueryKeys.detail(data.id), data);
    },
    ...options,
  });
};

/**
 * Hook to confirm a goods receipt
 */
export const useConfirmGoodsReceipt = (
  options?: UseMutationOptions<GoodsReceipt, Error, number>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: goodsReceiptsApi.confirmGoodsReceipt,
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: goodsReceiptsQueryKeys.lists() });
      queryClient.setQueryData(goodsReceiptsQueryKeys.detail(data.id), data);
      // Invalidate inventory and SKUs queries since confirming a receipt updates stock
      queryClient.invalidateQueries({ queryKey: inventoryQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: skusQueryKeys.lists() });
    },
    ...options,
  });
};