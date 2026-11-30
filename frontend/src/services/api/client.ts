import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiErrorEnvelope } from '@/types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthTokens(access: string | null, refresh?: string | null) {
  accessToken = access;
  if (refresh !== undefined) {
    refreshToken = refresh;
  }
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function registerUnauthorizedHandler(handler: () => void) {
  onUnauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken && config.headers) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorEnvelope>) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      refreshToken &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        const refreshRes = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { refreshToken },
          { withCredentials: true }
        );
        const tokens = refreshRes.data?.data?.tokens;
        if (tokens?.accessToken) {
          setAuthTokens(tokens.accessToken, tokens.refreshToken);
          originalRequest.headers.Authorization = `Bearer ${tokens.accessToken}`;
          return apiClient(originalRequest);
        }
      } catch {
        setAuthTokens(null, null);
        onUnauthorizedHandler?.();
      }
    }

    const normalizedMessage =
      error.response?.data?.error?.message ||
      error.message ||
      'An unexpected network error occurred.';

    return Promise.reject(new Error(normalizedMessage));
  }
);

export const IS_DEMO_MODE = (import.meta.env.VITE_APP_MODE || 'demo') === 'demo';
