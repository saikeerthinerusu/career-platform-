import axios, { AxiosError } from 'axios';
import { getDefaultApiUrl, normalizeApiUrl } from '../config/env';
import { getStoredApiUrl, getStoredToken } from './storage';

let currentBaseUrl = getDefaultApiUrl();
let onUnauthorizedCallback: (() => void) | null = null;

export const api = axios.create({
  baseURL: currentBaseUrl,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function setApiBaseUrl(url: string): void {
  currentBaseUrl = normalizeApiUrl(url) || getDefaultApiUrl();
  api.defaults.baseURL = currentBaseUrl;
}

export function getCurrentApiBaseUrl(): string {
  return currentBaseUrl;
}

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedCallback = handler;
}

export async function initApiBaseUrl(): Promise<string> {
  const saved = await getStoredApiUrl();
  if (saved) {
    setApiBaseUrl(saved);
  } else {
    setApiBaseUrl(getDefaultApiUrl());
  }
  return currentBaseUrl;
}

api.interceptors.request.use(async (config) => {
  config.baseURL = currentBaseUrl;
  const token = await getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401 && onUnauthorizedCallback) {
      const requestUrl = error.config?.url || '';
      if (!requestUrl.includes('/auth/login')) {
        onUnauthorizedCallback();
      }
    }
    return Promise.reject(error);
  }
);

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }
    if (error.code === 'ERR_NETWORK' || error.message === 'Network Error') {
      const targetUrl = error.config?.baseURL || currentBaseUrl;
      return `Cannot reach backend at ${targetUrl}. Check that FastAPI is running and your API URL is reachable.`;
    }
    if (error.message) {
      return error.message;
    }
  } else if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
