import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

export function getBasePath(): string {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/taphoa')) {
    return '/taphoa';
  }
  return '';
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? `${getBasePath()}/api/v1`;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Request interceptor - let browser set multipart boundary for FormData
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (config.data instanceof FormData && config.headers) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - preserve backend error code, message, details
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ code: string; message: string; details?: Record<string, unknown> }>) => {
    const errorCode = error.response?.data?.code;
    const errorMessage = error.response?.data?.message;

    const enhancedError = new Error(errorMessage ?? error.message) as Error & {
      code?: string;
      details?: Record<string, unknown>;
      response?: AxiosError['response'];
    };
    enhancedError.code = errorCode;
    enhancedError.details = error.response?.data?.details;
    enhancedError.response = error.response;

    if (error.response?.status === 401) {
      const loginPath = `${getBasePath()}/login`;
      if (window.location.pathname !== loginPath && window.location.pathname !== '/login') {
        window.location.href = loginPath;
      }
    }
    return Promise.reject(enhancedError);
  }
);

export default apiClient;
