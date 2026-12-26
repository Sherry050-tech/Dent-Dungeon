// lib/api.ts  (Phase 4: adds apiRequest for streaming responses)
import { tokens } from "./tokens";

const BASE = process.env.NEXT_PUBLIC_API_URL!;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public data?: unknown // extra info, e.g. { matches: [...] } or { conflicts: [...] }
  ) {
    super(message);
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

// One refresh at a time, even if 5 requests expire together
let refreshing: Promise<boolean> | null = null;

async function refreshTokens(): Promise<boolean> {
  const current = tokens.get();
  if (!current) return false;
  const res = await fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: current.refresh }),
  });
  if (!res.ok) {
    tokens.clear();
    return false;
  }
  tokens.set({
    access: (await res.json()).access_token,
    refresh: current.refresh,
  });
  return true;
}

// Shared by api() and apiBlob(): one fetch with the Bearer token, one refresh-and-retry on TOKEN_EXPIRED.
async function request(path: string, init: RequestInit, retried = false): Promise<Response> {
  const t = tokens.get();
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: {
        // For FormData the browser must set Content-Type itself (it adds the multipart boundary).
        ...(isForm ? {} : { "Content-Type": "application/json" }),
        ...(t ? { Authorization: `Bearer ${t.access}` } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Cannot reach the server. Check your connection.");
  }

  if (res.ok) return res;

  const data = await res.clone().json().catch(() => ({}));
  if (res.status === 401 && data.code === "TOKEN_EXPIRED" && !retried) {
    refreshing ??= refreshTokens().finally(() => {
      refreshing = null;
    });
    if (await refreshing) return request(path, init, true);
  }
  if (res.status === 401 && data.code !== "INVALID_CREDENTIALS") {
    onUnauthorized?.();
  }
  throw new ApiError(
    res.status,
    data.code ?? "UNKNOWN",
    data.detail ?? "Something went wrong",
    data.fields ?? {},
    data.data
  );
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(path, init);
  if (res.status === 204) return undefined as T;
  return (await res.json().catch(() => ({}))) as T;
}

// Authenticated file download (documents and images are never public URLs).
export async function apiBlob(path: string): Promise<Blob> {
  const res = await request(path, { headers: { Accept: "*/*" } });
  return res.blob();
}

// Raw authenticated request (same token refresh as api()), for responses that are read as a stream (SSE).
export function apiRequest(path: string, init: RequestInit = {}): Promise<Response> {
  return request(path, init);
}
