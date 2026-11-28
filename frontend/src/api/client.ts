import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

// Request interceptor - remove Content-Type for FormData
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle common errors
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ code: string; message: string; details?: unknown }>) => {
    // Extract error code from response for better error handling
    const errorCode = error.response?.data?.code;
    const errorMessage = error.response?.data?.message;

    // Create a new error with the backend error code and message
    const enhancedError = new Error(errorMessage ?? error.message) as Error & {
      code?: string;
      response?: AxiosError['response'];
    };
    enhancedError.code = errorCode;
    enhancedError.response = error.response;

    if (error.response?.status === 401) {
      // Unauthorized - redirect to login
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(enhancedError);
  }
);

export default apiClient;