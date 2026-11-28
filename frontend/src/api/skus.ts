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
  transformBackendSku,
  transformPaginatedResponse,
  transformCreateSkuRequestToBackend,
  transformUpdateSkuRequestToBackend,
  transformBackendCsvPreviewResponse,
  transformBackendCsvConfirmResponse
} from '@/api/transformers';
import type {
  Sku,
  PaginatedResponse,
  SkuListParams,
  CreateSkuRequest,
  UpdateSkuRequest,
  CsvPreviewResponse,
  CsvConfirmResponse
} from '@/types/api';

// ============================================================================
// API Functions
// ============================================================================

export const skusApi = {
  /**
   * Get paginated list of SKUs
   */
  async getSkus(params: SkuListParams = {}): Promise<PaginatedResponse<Sku>> {
    const { data } = await apiClient.get(ENDPOINTS.SKUS.LIST, { params });
    return transformPaginatedResponse(data, transformBackendSku, params);
  },

  /**
   * Find SKU by code (barcode or internal code)
   */
  async findByCode(code: string): Promise<Sku> {
    const { data } = await apiClient.get(ENDPOINTS.SKUS.GET_BY_CODE(code));
    return transformBackendSku(data);
  },

  /**
   * Create a new SKU
   */
  async createSku(payload: CreateSkuRequest): Promise<Sku> {
    const backendPayload = transformCreateSkuRequestToBackend(payload);
    const { data } = await apiClient.post(ENDPOINTS.SKUS.CREATE, backendPayload);
    return transformBackendSku(data);
  },

  /**
   * Update an existing SKU
   */
  async updateSku(id: number, payload: UpdateSkuRequest): Promise<Sku> {
    const backendPayload = transformUpdateSkuRequestToBackend(payload);
    const { data } = await apiClient.patch(ENDPOINTS.SKUS.UPDATE(id), backendPayload);
    return transformBackendSku(data);
  },

  /**
   * Preview CSV import
   */
  async previewImport(file: File): Promise<CsvPreviewResponse> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await apiClient.post(ENDPOINTS.SKUS.IMPORT_PREVIEW, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return transformBackendCsvPreviewResponse(data);
  },

  /**
   * Confirm CSV import
   */
  async confirmImport(importId: string): Promise<CsvConfirmResponse> {
    const { data } = await apiClient.post(ENDPOINTS.SKUS.IMPORT_CONFIRM, { import_id: importId });
    return transformBackendCsvConfirmResponse(data);
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const skusQueryKeys = {
  all: ['skus'] as const,
  lists: () => [...skusQueryKeys.all, 'list'] as const,
  list: (params: SkuListParams) => [...skusQueryKeys.lists(), params] as const,
  detail: (id: number) => [...skusQueryKeys.all, 'detail', id] as const,
  byCode: (code: string) => [...skusQueryKeys.all, 'byCode', code] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

/**
 * Hook to fetch paginated SKUs list
 */
export const useSkus = (
  params: SkuListParams = {},
  options?: Omit<UseQueryOptions<PaginatedResponse<Sku>, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: skusQueryKeys.list(params),
    queryFn: () => skusApi.getSkus(params),
    ...options,
  });
};

/**
 * Hook to fetch SKU by code
 */
export const useSkuByCode = (
  code: string,
  options?: Omit<UseQueryOptions<Sku, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: skusQueryKeys.byCode(code),
    queryFn: () => skusApi.findByCode(code),
    enabled: !!code,
    ...options,
  });
};

/**
 * Hook to create a new SKU
 */
export const useCreateSku = (
  options?: UseMutationOptions<Sku, Error, CreateSkuRequest>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: skusApi.createSku,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: skusQueryKeys.lists() });
    },
    ...options,
  });
};

/**
 * Hook to update an existing SKU
 */
export const useUpdateSku = (
  options?: UseMutationOptions<Sku, Error, { id: number; payload: UpdateSkuRequest }>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => skusApi.updateSku(id, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: skusQueryKeys.lists() });
      queryClient.setQueryData(skusQueryKeys.detail(data.id), data);
    },
    ...options,
  });
};

/**
 * Hook to preview CSV import
 */
export const usePreviewSkuImport = (
  options?: UseMutationOptions<CsvPreviewResponse, Error, File>
) => {
  return useMutation({
    mutationFn: skusApi.previewImport,
    ...options,
  });
};

/**
 * Hook to confirm CSV import
 */
export const useConfirmSkuImport = (
  options?: UseMutationOptions<CsvConfirmResponse, Error, string>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: skusApi.confirmImport,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: skusQueryKeys.lists() });
    },
    ...options,
  });
};
