import { expireSession, getToken, refreshSession } from './session';

const SESSION_EXPIRED = 'Sua sessão expirou. Entre novamente para continuar.';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Chamada autenticada. Em 401 tenta uma renovação de sessão e repete a chamada uma vez
 * (fluxo 401 → refresh → retry, da arquitetura).
 */
export async function api<T>(base: string, path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);

  const res = await fetch(`${base}${path}`, { ...init, headers, credentials: 'include' });

  if (res.status === 401) {
    if (!retry) {
      expireSession(SESSION_EXPIRED);
      throw new ApiError(401, SESSION_EXPIRED);
    }
    try {
      await refreshSession();
    } catch {
      expireSession(SESSION_EXPIRED);
      throw new ApiError(401, SESSION_EXPIRED);
    }
    return api<T>(base, path, init, false);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.error ?? body.message ?? res.statusText);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
