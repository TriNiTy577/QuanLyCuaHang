import {
  useQuery,
  useMutation,
  type UseQueryOptions,
  type UseMutationOptions,
  useQueryClient,
} from '@tanstack/react-query';
import apiClient from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import { transformBackendOrder } from '@/api/transformers';
import type {
  Order,
  AddOrderItemRequest,
  UpdateOrderItemRequest,
  CashPaymentRequest,
} from '@/types/api';

// ============================================================================
// API Functions
// ============================================================================

export const orderApi = {
  async createOrder(): Promise<Order> {
    const { data: response } = await apiClient.post(ENDPOINTS.ORDERS.CREATE, {});
    return transformBackendOrder(response);
  },

  async getOrder(id: number | string): Promise<Order> {
    const { data } = await apiClient.get(ENDPOINTS.ORDERS.GET(id));
    return transformBackendOrder(data);
  },

  async addItem(orderId: number | string, data: AddOrderItemRequest): Promise<Order> {
    const { data: response } = await apiClient.post(ENDPOINTS.ORDERS.ADD_ITEM(orderId), data);
    return transformBackendOrder(response);
  },

  async updateItem(orderId: number | string, itemId: number | string, data: UpdateOrderItemRequest): Promise<Order> {
    const { data: response } = await apiClient.patch(ENDPOINTS.ORDERS.UPDATE_ITEM(orderId, itemId), data);
    return transformBackendOrder(response);
  },

  async deleteItem(orderId: number | string, itemId: number | string): Promise<Order> {
    const { data: response } = await apiClient.delete(ENDPOINTS.ORDERS.DELETE_ITEM(orderId, itemId));
    return transformBackendOrder(response);
  },

  async discount(id: number, amount: number, expected: number): Promise<Order> {
    const { data } = await apiClient.patch(ENDPOINTS.ORDERS.GET(id) + '/discount', {
      discount_amount: amount, expected_total: expected,
    });
    return transformBackendOrder(data);
  },

  async cancelOrder(id: number | string): Promise<Order> {
    const { data: response } = await apiClient.post(ENDPOINTS.ORDERS.CANCEL(id), {});
    return transformBackendOrder(response);
  },

  async payCash(id: number | string, data: CashPaymentRequest): Promise<Order> {
    const { data: response } = await apiClient.post(ENDPOINTS.ORDERS.PAY_CASH(id), data);
    return transformBackendOrder(response);
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const orderQueryKeys = {
  all: ['orders'] as const,
  detail: (id: number | string) => [...orderQueryKeys.all, 'detail', id] as const,
  current: () => [...orderQueryKeys.all, 'current'] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

export const useCreateOrder = (options?: Omit<UseMutationOptions<Order, Error, void>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => orderApi.createOrder(),
    onSuccess: (order) => {
      queryClient.setQueryData(orderQueryKeys.detail(order.id), order);
      queryClient.setQueryData(orderQueryKeys.current(), order);
    },
    ...options,
  });
};

export const useOrder = (
  id: number | string | undefined,
  options?: Omit<UseQueryOptions<Order, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: orderQueryKeys.detail(id ?? ''),
    queryFn: () => orderApi.getOrder(id!),
    enabled: !!id,
    ...options,
  });
};

export const useCurrentOrder = (options?: Omit<UseQueryOptions<Order, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: orderQueryKeys.current(),
    queryFn: () => orderApi.getOrder(0), // Will be replaced by createOrder mutation
    enabled: false, // Only enabled when we explicitly set query data
    ...options,
  });
};

export const useAddOrderItem = (options?: Omit<UseMutationOptions<Order, Error, { orderId: number | string; data: AddOrderItemRequest }>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, data }) => orderApi.addItem(orderId, data),
    onSuccess: (order, variables) => {
      queryClient.setQueryData(orderQueryKeys.detail(variables.orderId), order);
      queryClient.setQueryData(orderQueryKeys.current(), order);
    },
    ...options,
  });
};

export const useUpdateOrderItem = (options?: Omit<UseMutationOptions<Order, Error, { orderId: number | string; itemId: number | string; data: UpdateOrderItemRequest }>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, itemId, data }) => orderApi.updateItem(orderId, itemId, data),
    onSuccess: (order, variables) => {
      queryClient.setQueryData(orderQueryKeys.detail(variables.orderId), order);
      queryClient.setQueryData(orderQueryKeys.current(), order);
    },
    ...options,
  });
};

export const useDeleteOrderItem = (options?: Omit<UseMutationOptions<Order, Error, { orderId: number | string; itemId: number | string }>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, itemId }) => orderApi.deleteItem(orderId, itemId),
    onSuccess: (order, variables) => {
      queryClient.setQueryData(orderQueryKeys.detail(variables.orderId), order);
      queryClient.setQueryData(orderQueryKeys.current(), order);
    },
    ...options,
  });
};

export const useCancelOrder = (options?: Omit<UseMutationOptions<Order, Error, number | string>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => orderApi.cancelOrder(id),
    onSuccess: (order, id) => {
      queryClient.setQueryData(orderQueryKeys.detail(id), order);
      queryClient.setQueryData(orderQueryKeys.current(), null);
      // Invalidate shift queries since cash sales changed
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    ...options,
  });
};

export const usePayCash = (options?: Omit<UseMutationOptions<Order, Error, { orderId: number | string; data: CashPaymentRequest }>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, data }) => orderApi.payCash(orderId, data),
    onSuccess: (order) => {
      queryClient.setQueryData(orderQueryKeys.detail(order.id), order);
      queryClient.setQueryData(orderQueryKeys.current(), null);
      // Invalidate shift queries since cash sales changed
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
    },
    ...options,
  });
};