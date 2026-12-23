import type {
  ActiveParkingSession,
  ParkingHistoryItem,
  ParkingRatePreset,
} from "./parking";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface RegistrationQuota {
  used: number;
  limit: number;
  remaining: number;
  open: boolean;
}

export interface SessionResponse {
  authenticated: boolean;
  user: AuthUser | null;
  quota: RegistrationQuota;
}

export interface ParkingStatePayload {
  presets: ParkingRatePreset[];
  selectedPresetId: string;
  activeSession: ActiveParkingSession | null;
  soundAlert: boolean;
  history: ParkingHistoryItem[];
}

export class ApiError extends Error {
  status: number;
  code?: string;
  quota?: RegistrationQuota;

  constructor(
    message: string,
    status: number,
    code?: string,
    quota?: RegistrationQuota
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.quota = quota;
  }
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new ApiError(
      "Las rutas /api de Cloudflare Pages Functions no están activas en este servidor. Usa `npm run dev` (o `npm run pages:dev`) con Wrangler.",
      503,
      "API_UNAVAILABLE"
    );
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    quota?: RegistrationQuota;
  };

  if (!res.ok) {
    throw new ApiError(
      data.error || `Error HTTP ${res.status}`,
      res.status,
      data.code,
      data.quota
    );
  }

  return data as T;
}

export function fetchSession(): Promise<SessionResponse> {
  return apiRequest<SessionResponse>("/api/auth/session", { method: "GET" });
}

export function loginWithEmail(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; quota: RegistrationQuota }> {
  return apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function registerWithEmail(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; quota: RegistrationQuota }> {
  return apiRequest("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function logoutSession(): Promise<{ ok: boolean }> {
  return apiRequest("/api/auth/logout", { method: "POST" });
}

export function fetchParkingState(): Promise<ParkingStatePayload> {
  return apiRequest<ParkingStatePayload>("/api/parking/state", {
    method: "GET",
  });
}

export function saveParkingState(input: {
  presets: ParkingRatePreset[];
  selectedPresetId: string;
  activeSession: ActiveParkingSession | null;
  soundAlert: boolean;
}): Promise<{ ok: boolean }> {
  return apiRequest("/api/parking/state", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function createParkingHistory(
  item: ParkingHistoryItem
): Promise<{ ok: boolean }> {
  return apiRequest("/api/parking/history", {
    method: "POST",
    body: JSON.stringify(item),
  });
}

export function deleteParkingHistoryItem(id: string): Promise<{ ok: boolean }> {
  return apiRequest(`/api/parking/history?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function clearParkingHistory(): Promise<{ ok: boolean }> {
  return apiRequest("/api/parking/history?all=true", {
    method: "DELETE",
  });
}
