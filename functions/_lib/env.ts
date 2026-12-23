import { neon } from "@neondatabase/serverless";

export interface Env {
  DATABASE_URL: string;
  NEON_AUTH_URL: string;
  NEON_AUTH_JWKS_URL: string;
  MAX_REGISTERED_USERS?: string;
}

export function getSql(env: Env) {
  if (!env.DATABASE_URL) {
    throw new Error("DATABASE_URL no está configurada.");
  }
  return neon(env.DATABASE_URL);
}

export function getMaxRegisteredUsers(env: Env): number {
  const parsed = Number(env.MAX_REGISTERED_USERS ?? "20");
  if (!Number.isFinite(parsed) || parsed < 1) return 20;
  return Math.floor(parsed);
}

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}
