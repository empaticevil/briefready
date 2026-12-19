import type {
  BriefData,
  OtpProvidersStatus,
  SessionInfo,
  ShareRecord,
  UserProfile,
} from '../types/brief';

let memoryToken: string | null = null;

export function setMemoryToken(tok: string | null): void {
  memoryToken = tok;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T;
}

export async function apiCall<T = Record<string, unknown>>(
  path: string,
  method: string = 'GET',
  body?: unknown,
  overrideToken?: string | null
): Promise<ApiResult<T>> {
  const tk = overrideToken !== undefined ? overrideToken : memoryToken;
  const headers: Record<string, string> = {
    'X-Requested-With': 'BriefReady',
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (tk) {
    headers['Authorization'] = `Bearer ${tk}`;
  }

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data: unknown = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  return { ok: res.ok, status: res.status, data: data as T };
}

export const api = {
  ping: () => apiCall<{ app: string; ok: boolean; providers: OtpProvidersStatus }>('/ping'),
  providers: () => apiCall<OtpProvidersStatus>('/auth/providers'),
  me: () => apiCall<{ authenticated: boolean; user: UserProfile | null }>('/auth/me'),
  lookupUser: (identifier: string) =>
    apiCall<{ name: string; key: string; salt: string; created: number }>(`/user/${encodeURIComponent(identifier)}`),
  signup: (payload: { name: string; salt: string; hash: string; created: number; email?: string; phone?: string }) =>
    apiCall<{ token: string; name: string; created: number; user: UserProfile; message?: string }>('/signup', 'POST', payload),
  login: (identifier: string, hash: string) =>
    apiCall<{ token: string; name: string; user: UserProfile; message?: string }>('/login', 'POST', { key: identifier, hash }),
  logout: () => apiCall<{ ok: boolean }>('/logout', 'POST'),
  changePassword: (oldHash: string, salt: string, hash: string) =>
    apiCall<{ ok: boolean; message?: string }>('/password', 'POST', { oldHash, salt, hash }),
  requestOtp: (channel: 'email' | 'sms', target: string) =>
    apiCall<{ ok: boolean; message?: string; error?: string; expiresInSeconds?: number }>('/auth/otp/request', 'POST', { channel, target }),
  verifyOtp: (channel: 'email' | 'sms', target: string, code: string) =>
    apiCall<{ ok: boolean; user?: UserProfile; message?: string }>('/auth/otp/verify', 'POST', { channel, target, code }),
  requestPasswordReset: (channel: 'email' | 'sms', target: string) =>
    apiCall<{ ok: boolean; message?: string; error?: string }>('/auth/password/reset/request', 'POST', { channel, target }),
  confirmPasswordReset: (payload: { channel: 'email' | 'sms'; target: string; code: string; salt: string; hash: string }) =>
    apiCall<{ ok: boolean; message?: string }>('/auth/password/reset/confirm', 'POST', payload),
  sessions: () => apiCall<{ sessions: SessionInfo[] }>('/auth/sessions'),
  revokeSession: (id: string) => apiCall<{ ok: boolean; signedOutCurrent: boolean }>(`/auth/sessions/${encodeURIComponent(id)}`, 'DELETE'),
  revokeOtherSessions: () => apiCall<{ ok: boolean; removed: number }>('/auth/sessions/revoke-others', 'POST'),
  getData: () =>
    apiCall<{
      draft?: { value: unknown; updated: number };
      history?: { value: unknown; updated: number };
    }>('/data'),
  putData: (kind: 'draft' | 'history', value: unknown, updated: number) =>
    apiCall<{ ok: boolean; stale?: boolean; updated?: number }>(`/data/${kind}`, 'PUT', { value, updated }),
  createShare: (title: string, brief: BriefData, imageCount: number) =>
    apiCall<{ ok: boolean; id: string; title: string; created: number; exp: number; message?: string }>('/share', 'POST', {
      title,
      brief,
      imageCount,
    }),
  listShares: () => apiCall<{ shares: Array<{ id: string; title: string; created: number; exp: number; imageCount: number }> }>('/share'),
  deleteShare: (id: string) => apiCall<{ ok: boolean }>(`/share/${encodeURIComponent(id)}`, 'DELETE'),
  getPublicShare: (id: string) => apiCall<ShareRecord & { message?: string }>(`/public/share/${encodeURIComponent(id)}`),
};
