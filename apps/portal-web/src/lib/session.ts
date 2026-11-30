import { AUTH_URL } from './config';

// Access token fica só em memória. O refresh token vive no cookie HttpOnly do auth-service.
type Session = { accessToken: string; expiresAtMs: number };

let session: Session | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function decodeExp(token: string): number {
  const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const payload = JSON.parse(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=')));
  return payload.exp * 1000;
}

function emit() {
  listeners.forEach((l) => l());
}

export function getToken(): string | null {
  return session?.accessToken ?? null;
}

export function setToken(accessToken: string | null): void {
  clearTimeout(refreshTimer);
  session = accessToken ? { accessToken, expiresAtMs: decodeExp(accessToken) } : null;
  if (session) {
    // Renovação preventiva: 30 segundos antes de expirar.
    const delay = Math.max(session.expiresAtMs - Date.now() - 30_000, 0);
    refreshTimer = setTimeout(() => {
      refreshSession().catch(() => setToken(null));
    }, delay);
  }
  emit();
}

/** Troca o refresh token (cookie) por um access token novo. */
export async function refreshSession(): Promise<string> {
  const res = await fetch(`${AUTH_URL}/auth/refresh`, { method: 'POST', credentials: 'include' });
  if (!res.ok) throw new Error('sessão expirada');
  const { accessToken } = await res.json();
  setToken(accessToken);
  return accessToken;
}

let notice: string | null = null;

/** Encerra a sessão local e leva o usuário ao login com uma explicação. */
export function expireSession(message: string): void {
  notice = message;
  setToken(null);
}

/** Lê e limpa o aviso de sessão encerrada (exibido uma vez, na tela de login). */
export function takeNotice(): string | null {
  const current = notice;
  notice = null;
  return current;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
