import {
  useQuery,
  useMutation,
  type UseQueryOptions,
  type UseMutationOptions,
  useQueryClient,
} from '@tanstack/react-query';
import apiClient from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import { transformBackendShift } from '@/api/transformers';
import type {
  Shift,
  OpenShiftRequest,
  CloseShiftRequest,
  ApproveShiftRequest,
} from '@/types/api';

// ============================================================================
// API Functions
// ============================================================================

export const shiftApi = {
  async openShift(data: OpenShiftRequest): Promise<Shift> {
    const { data: response } = await apiClient.post(ENDPOINTS.SHIFTS.OPEN, data);
    return transformBackendShift(response);
  },

  async getCurrentShift(): Promise<Shift> {
    const { data } = await apiClient.get(ENDPOINTS.SHIFTS.CURRENT);
    return transformBackendShift(data);
  },

  async listShifts(status?: string): Promise<Shift[]> {
    const { data } = await apiClient.get(ENDPOINTS.SHIFTS.LIST, {
      params: { status },
    });
    // Backend listShifts returns { items: Shift[], total: number }
    return (data.items as any[]).map(transformBackendShift);
  },

  async getPendingApprovalsCount(): Promise<number> {
    const { data } = await apiClient.get(ENDPOINTS.SHIFTS.LIST, {
      params: { status: 'PENDING_APPROVAL' },
    });
    return data.total || 0;
  },

  async closeShift(id: number | string, data: CloseShiftRequest): Promise<Shift> {
    const { data: response } = await apiClient.post(ENDPOINTS.SHIFTS.CLOSE(id), data);
    return transformBackendShift(response);
  },

  async approveShift(id: number | string, data: ApproveShiftRequest): Promise<Shift> {
    const { data: response } = await apiClient.post(ENDPOINTS.SHIFTS.APPROVE(id), data);
    return transformBackendShift(response);
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const shiftQueryKeys = {
  all: ['shifts'] as const,
  current: () => [...shiftQueryKeys.all, 'current'] as const,
  list: (status?: string) => [...shiftQueryKeys.all, 'list', status] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

export const useCurrentShift = (options?: Omit<UseQueryOptions<Shift, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: shiftQueryKeys.current(),
    queryFn: () => shiftApi.getCurrentShift(),
    ...options,
  });
};

export const useListShifts = (status?: string, options?: Omit<UseQueryOptions<Shift[], Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: shiftQueryKeys.list(status),
    queryFn: () => shiftApi.listShifts(status),
    ...options,
  });
};

export const usePendingApprovalsCount = (options?: Omit<UseQueryOptions<number, Error>, 'queryKey' | 'queryFn'>) => {
  return useQuery({
    queryKey: [...shiftQueryKeys.all, 'pending-count'],
    queryFn: () => shiftApi.getPendingApprovalsCount(),
    refetchInterval: 30000, // Refetch every 30 seconds
    ...options,
  });
};

export const useOpenShift = (options?: Omit<UseMutationOptions<Shift, Error, OpenShiftRequest>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: shiftApi.openShift,
    onSuccess: (shift) => {
      queryClient.setQueryData(shiftQueryKeys.current(), shift);
      // Invalidate all shift list queries regardless of status filter
      queryClient.invalidateQueries({ queryKey: shiftQueryKeys.all });
    },
    ...options,
  });
};

export const useCloseShift = (options?: Omit<UseMutationOptions<Shift, Error, { id: number; data: CloseShiftRequest }>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => shiftApi.closeShift(id, data),
    onSuccess: () => {
      queryClient.setQueryData(shiftQueryKeys.current(), null);
      // Invalidate all shift list queries regardless of status filter
      queryClient.invalidateQueries({ queryKey: shiftQueryKeys.all });
      // Also invalidate single shift detail query
      queryClient.invalidateQueries({ queryKey: ['shift'] });
      // And dashboard for pending approvals card
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    ...options,
  });
};

export const useApproveShift = (options?: Omit<UseMutationOptions<Shift, Error, { id: number; data: ApproveShiftRequest }>, 'mutationFn'>) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => shiftApi.approveShift(id, data),
    onSuccess: () => {
      // Invalidate all shift list queries regardless of status filter
      queryClient.invalidateQueries({ queryKey: shiftQueryKeys.all });
      // Also invalidate single shift detail query
      queryClient.invalidateQueries({ queryKey: ['shift'] });
      // And dashboard for pending approvals card
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    ...options,
  });
};
