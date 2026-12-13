import { NativeModules, Platform } from 'react-native';

function getDevServerHost(): string | null {
  try {
    const sourceCode = NativeModules?.SourceCode as
      | { scriptURL?: string; getConstants?: () => { scriptURL?: string } }
      | undefined;
    const scriptURL =
      sourceCode?.getConstants?.()?.scriptURL ?? sourceCode?.scriptURL;
    if (!scriptURL) return null;

    const match = scriptURL.match(/^https?:\/\/([^:/]+)/i);
    const host = match?.[1];
    if (!host) return null;

    const isLanOrLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^10\.\d+\.\d+\.\d+$/.test(host) ||
      /^192\.168\.\d+\.\d+$/.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(host);

    return isLanOrLocal ? host : null;
  } catch {
    return null;
  }
}

export function getDefaultApiUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  const devHost = getDevServerHost();
  if (devHost) {
    if (
      Platform.OS === 'android' &&
      (devHost === 'localhost' || devHost === '127.0.0.1')
    ) {
      return 'http://10.0.2.2:8001';
    }
    return `http://${devHost}:8001`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8001';
  }

  return 'http://127.0.0.1:8001';
}

export function normalizeApiUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}
