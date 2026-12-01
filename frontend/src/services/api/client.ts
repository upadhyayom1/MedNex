import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiEnvelope, ApiErrorEnvelope } from '@/types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const SESSION_KEY = 'mednex.session';
export const IS_DEMO_MODE = import.meta.env.VITE_APP_MODE === 'demo';

type SavedSession = { id: string; refreshToken: string };

function loadSession(storage: Storage): SavedSession | null {
  const raw = storage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw);
    return typeof session.id === 'string' && typeof session.refreshToken === 'string' ? session : null;
  } catch {
    return null;
  }
}

let accessToken: string | null = null;
let storage = !IS_DEMO_MODE && !loadSession(sessionStorage) && loadSession(localStorage) ? localStorage : sessionStorage;
let session = IS_DEMO_MODE ? null : loadSession(storage);
let refreshing: Promise<string> | undefined;
let onUnauthorizedHandler: (() => void) | undefined;

export function setAuthTokens(
  access: string | null,
  refresh: string | null,
  options?: { sessionId: string; remember: boolean },
) {
  const previous = session;
  accessToken = access;
  if (options || !refresh) {
    if (previous && loadSession(storage)?.id === previous.id) storage.removeItem(SESSION_KEY);
    storage = options?.remember ? localStorage : sessionStorage;
  }
  const id = options?.sessionId ?? previous?.id;
  session = refresh && id ? { id, refreshToken: refresh } : null;
  if (session) storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function hasSavedSession() {
  return Boolean(session);
}

export function registerUnauthorizedHandler(handler: () => void) {
  onUnauthorizedHandler = handler;
  return () => { onUnauthorizedHandler = undefined; };
}

export function refreshSession(): Promise<string> {
  if (refreshing) return refreshing;
  const current = session;
  const currentStorage = storage;
  if (!current) return Promise.reject(new Error('Sign in to continue'));

  const rotate = async () => {
    try {
      const saved = loadSession(currentStorage);
      if (session?.id !== current.id || saved?.id !== current.id) throw new Error('Session changed');
      const { data } = await axios.post<ApiEnvelope<{ tokens: { accessToken: string; refreshToken: string } }>>(
        `${API_BASE_URL}/auth/refresh`, { refreshToken: saved.refreshToken }, { timeout: 15000 }
      );
      if (session?.id !== current.id || loadSession(currentStorage)?.id !== current.id) throw new Error('Session changed');
      setAuthTokens(data.data.tokens.accessToken, data.data.tokens.refreshToken);
      return data.data.tokens.accessToken;
    } catch (error) {
      if (session?.id === current.id && (
        loadSession(currentStorage)?.id !== current.id ||
        (axios.isAxiosError(error) && [400, 401, 403].includes(error.response?.status ?? 0))
      )) {
        setAuthTokens(null, null);
        onUnauthorizedHandler?.();
      }
      throw error;
    }
  };

  const request = currentStorage === localStorage && navigator.locks
    ? navigator.locks.request(`mednex.refresh.${current.id}`, rotate)
    : rotate();
  refreshing = request.finally(() => { refreshing = undefined; });
  return refreshing;
}

export const apiClient = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

apiClient.interceptors.request.use((config) => {
  if (IS_DEMO_MODE && config.url !== '/health/live') throw new Error('Demo mode');
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorEnvelope>) => {
    const request = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status === 401 && request && !request._retry && session &&
      (!request.url?.startsWith('/auth/') || request.url === '/auth/logout')) {
      request._retry = true;
      const token = accessToken && request.headers.Authorization !== `Bearer ${accessToken}`
        ? accessToken : await refreshSession();
      request.headers.Authorization = `Bearer ${token}`;
      return apiClient(request);
    }
    const apiError = error.response?.data?.error;
    const detail = Array.isArray(apiError?.details) ? apiError.details[0]?.message : undefined;
    throw new Error(detail || apiError?.message || error.message || 'Unable to reach MedNex');
  }
);

export async function getPaged<T>(path: string, params?: Record<string, unknown>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null | undefined;
  do {
    const { data } = await apiClient.get<ApiEnvelope<T[]>>(path, { params: { limit: 100, ...params, cursor } });
    items.push(...data.data);
    cursor = data.meta.nextCursor;
  } while (cursor);
  return items;
}
