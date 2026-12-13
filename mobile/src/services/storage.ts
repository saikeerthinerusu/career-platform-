import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserInfo } from '../types/api';

const TOKEN_KEY = 'career_platform_token';
const USER_KEY = 'career_platform_user';
const API_URL_KEY = 'career_platform_api_url';

export async function getStoredToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function setStoredToken(token: string): Promise<void> {
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

export async function getStoredUser(): Promise<UserInfo | null> {
  const raw = await AsyncStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserInfo;
  } catch {
    return null;
  }
}

export async function setStoredUser(user: UserInfo): Promise<void> {
  await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
}

export async function getStoredApiUrl(): Promise<string | null> {
  return AsyncStorage.getItem(API_URL_KEY);
}

export async function setStoredApiUrl(url: string | null): Promise<void> {
  if (!url) {
    await AsyncStorage.removeItem(API_URL_KEY);
  } else {
    await AsyncStorage.setItem(API_URL_KEY, url);
  }
}

export async function clearAuthStorage(): Promise<void> {
  await AsyncStorage.multiRemove([TOKEN_KEY, USER_KEY]);
}
