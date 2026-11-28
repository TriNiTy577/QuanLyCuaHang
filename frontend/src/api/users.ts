import {
  useQuery,
  useMutation,
  useQueryClient,
  type UseQueryOptions,
  type UseMutationOptions,
} from '@tanstack/react-query';
import apiClient from '@/api/client';
import { ENDPOINTS } from '@/api/endpoints';
import { transformBackendUser, transformPaginatedResponse, transformUserToBackend } from '@/api/transformers';
import type { User, PaginatedResponse, Role, UserStatus } from '@/types/api';
import type { AxiosError } from 'axios';

// ============================================================================
// Types
// ============================================================================

export interface UsersListParams {
  page?: number;
  size?: number;
  q?: string; // search query (username/full_name)
}

export interface CreateUserPayload {
  username: string;
  password: string;
  full_name: string;
  roles: Role[];
}

export interface UpdateUserPayload {
  full_name?: string;
  roles?: Role[];
  status?: UserStatus;
}

export interface UpdateUserRolesPayload {
  roles: Role[];
}

export interface ResetPasswordResponse {
  temp_password: string;
}

// ============================================================================
// API Functions
// ============================================================================

export const usersApi = {
  /**
   * Get paginated list of users
   */
  async getUsers(params: UsersListParams = {}): Promise<PaginatedResponse<User>> {
    const { data } = await apiClient.get(ENDPOINTS.USERS.LIST, { params });
    return transformPaginatedResponse(data, transformBackendUser, params);
  },

  /**
   * Create a new user
   */
  async createUser(payload: CreateUserPayload): Promise<User> {
    const { data } = await apiClient.post(ENDPOINTS.USERS.CREATE, payload);
    return transformBackendUser(data);
  },

  /**
   * Update user (full_name, roles, status)
   */
  async updateUser(id: number, payload: UpdateUserPayload): Promise<User> {
    const { data } = await apiClient.patch(ENDPOINTS.USERS.UPDATE(id), transformUserToBackend(payload));
    return transformBackendUser(data);
  },

  /**
   * Update user roles only
   */
  async updateUserRoles(id: number, roles: Role[]): Promise<User> {
    const { data } = await apiClient.put(ENDPOINTS.USERS.UPDATE_ROLES(id), { roles });
    return transformBackendUser(data);
  },

  /**
   * Reset user password - returns temp password
   */
  async resetPassword(id: number): Promise<ResetPasswordResponse> {
    const { data } = await apiClient.post(ENDPOINTS.USERS.RESET_PASSWORD(id));
    return data;
  },
};

// ============================================================================
// Query Keys
// ============================================================================

export const usersQueryKeys = {
  all: ['users'] as const,
  lists: () => [...usersQueryKeys.all, 'list'] as const,
  list: (params: UsersListParams) => [...usersQueryKeys.lists(), params] as const,
  detail: (id: number) => [...usersQueryKeys.all, 'detail', id] as const,
};

// ============================================================================
// React Query Hooks
// ============================================================================

/**
 * Hook to fetch paginated users list
 */
export const useUsers = (
  params: UsersListParams = {},
  options?: Omit<UseQueryOptions<PaginatedResponse<User>, Error>, 'queryKey' | 'queryFn'>
) => {
  return useQuery({
    queryKey: usersQueryKeys.list(params),
    queryFn: () => usersApi.getUsers(params),
    ...options,
  });
};

/**
 * Hook to create a new user
 */
export const useCreateUser = (
  options?: UseMutationOptions<User, Error, CreateUserPayload>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: usersApi.createUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: usersQueryKeys.lists() });
    },
    ...options,
  });
};

/**
 * Hook to update user (full_name, roles, status)
 */
export const useUpdateUser = (
  options?: UseMutationOptions<User, Error, { id: number; payload: UpdateUserPayload }>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }) => usersApi.updateUser(id, payload),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: usersQueryKeys.lists() });
      queryClient.setQueryData(usersQueryKeys.detail(data.id), data);
    },
    ...options,
  });
};

/**
 * Hook to update user roles
 */
export const useUpdateUserRoles = (
  options?: UseMutationOptions<User, Error, { id: number; roles: Role[] }>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, roles }) => usersApi.updateUserRoles(id, roles),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: usersQueryKeys.lists() });
      queryClient.setQueryData(usersQueryKeys.detail(data.id), data);
    },
    ...options,
  });
};

/**
 * Hook to reset user password
 */
export const useResetPassword = (
  options?: UseMutationOptions<ResetPasswordResponse, Error, number>
) => {
  return useMutation({
    mutationFn: usersApi.resetPassword,
    ...options,
  });
};

/**
 * Type guard to check if error is API error with code
 */
export const isApiError = (error: unknown): error is Error & { code?: string; response?: AxiosError['response'] } => {
  return error instanceof Error && ('code' in error || 'response' in error);
};

/**
 * Get user-friendly error message from API error
 */
export const getUserErrorMessage = async (error: unknown): Promise<string> => {
  if (isApiError(error) && error.code) {
    const { getErrorMessage } = await import('@/types/api');
    return getErrorMessage(error.code);
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'Đã có lỗi xảy ra';
};