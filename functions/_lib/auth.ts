import { createRemoteJWKSet, jwtVerify } from "jose";
import { getMaxRegisteredUsers, getSql, type Env } from "./env";

export const JWT_COOKIE_NAME = "pt_jwt";
export const NEON_SESSION_COOKIE_NAME = "pt_neon_session";

export interface AuthenticatedUser {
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

export interface AuthResult {
  user: AuthenticatedUser;
  refreshedJwt: string | null;
}

let cachedJwksUrl: string | null = null;
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks(jwksUrl: string) {
  if (cachedJwks && cachedJwksUrl === jwksUrl) {
    return cachedJwks;
  }
  cachedJwksUrl = jwksUrl;
  cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
  return cachedJwks;
}

export function isHttpsRequest(request: Request): boolean {
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return true;
  }
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("Cookie");
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (name) {
      try {
        result[name] = decodeURIComponent(val);
      } catch {
        result[name] = val;
      }
    }
  }
  return result;
}

export function buildCookieHeader(
  name: string,
  value: string,
  options: { maxAge: number; secure: boolean }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${options.maxAge}`,
  ];
  if (options.secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function appendAuthCookies(
  headers: Headers,
  request: Request,
  tokens: { jwt?: string | null; neonSession?: string | null }
): void {
  const secure = isHttpsRequest(request);
  if (tokens.jwt) {
    headers.append(
      "Set-Cookie",
      buildCookieHeader(JWT_COOKIE_NAME, tokens.jwt, {
        maxAge: 60 * 14, // 14 min (JWT expira a los 15 min)
        secure,
      })
    );
  }
  if (tokens.neonSession) {
    headers.append(
      "Set-Cookie",
      buildCookieHeader(NEON_SESSION_COOKIE_NAME, tokens.neonSession, {
        maxAge: 60 * 60 * 24 * 7, // 7 días
        secure,
      })
    );
  }
}

export function appendClearAuthCookies(headers: Headers, request: Request): void {
  const secure = isHttpsRequest(request);
  headers.append(
    "Set-Cookie",
    buildCookieHeader(JWT_COOKIE_NAME, "", { maxAge: 0, secure })
  );
  headers.append(
    "Set-Cookie",
    buildCookieHeader(NEON_SESSION_COOKIE_NAME, "", { maxAge: 0, secure })
  );
}

export function extractNeonSessionCookie(res: Response): string | null {
  const rawList: string[] = [];
  const anyHeaders = res.headers as unknown as {
    getSetCookie?: () => string[];
  };
  if (typeof anyHeaders.getSetCookie === "function") {
    rawList.push(...anyHeaders.getSetCookie());
  } else {
    const single = res.headers.get("set-cookie");
    if (single) rawList.push(single);
  }

  for (const cookieStr of rawList) {
    const match = /((?:__Secure-)?neon-auth\.session_token=[^;]+)/i.exec(
      cookieStr
    );
    if (match) {
      return match[1];
    }
  }
  return null;
}

export async function mintNeonJwt(
  neonSessionCookie: string,
  env: Env
): Promise<string | null> {
  const authOrigin = new URL(env.NEON_AUTH_URL).origin;
  const res = await fetch(`${env.NEON_AUTH_URL}/token`, {
    method: "GET",
    headers: {
      Origin: authOrigin,
      Cookie: neonSessionCookie,
    },
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as { token?: string } | null;
  return typeof data?.token === "string" ? data.token : null;
}

export async function verifyNeonJwt(
  jwt: string,
  env: Env
): Promise<AuthenticatedUser | null> {
  try {
    const authOrigin = new URL(env.NEON_AUTH_URL).origin;
    const jwks = getJwks(env.NEON_AUTH_JWKS_URL);
    const { payload } = await jwtVerify(jwt, jwks, {
      issuer: authOrigin,
      audience: authOrigin,
    });

    const id = typeof payload.sub === "string" ? payload.sub : "";
    const email = typeof payload.email === "string" ? payload.email : "";
    const name = typeof payload.name === "string" ? payload.name : "";

    if (!id || !email) return null;
    return { id, email, name };
  } catch {
    return null;
  }
}

export async function authenticateRequest(
  request: Request,
  env: Env
): Promise<AuthResult | null> {
  const cookies = parseCookies(request);
  const existingJwt = cookies[JWT_COOKIE_NAME];

  if (existingJwt) {
    const verified = await verifyNeonJwt(existingJwt, env);
    if (verified) {
      return { user: verified, refreshedJwt: null };
    }
  }

  const neonSession = cookies[NEON_SESSION_COOKIE_NAME];
  if (!neonSession) return null;

  const freshJwt = await mintNeonJwt(neonSession, env);
  if (!freshJwt) return null;

  const verified = await verifyNeonJwt(freshJwt, env);
  if (!verified) return null;

  return { user: verified, refreshedJwt: freshJwt };
}

export async function getRegistrationQuota(
  env: Env
): Promise<RegistrationQuota> {
  const sql = getSql(env);
  const limit = getMaxRegisteredUsers(env);

  const [authRow] = await sql`
    SELECT COUNT(*)::int AS total FROM neon_auth."user"
  `;
  const [profileRow] = await sql`
    SELECT COUNT(*)::int AS total FROM public.parking_profiles
  `;

  const used = Math.max(
    Number(authRow?.total ?? 0),
    Number(profileRow?.total ?? 0)
  );
  const remaining = Math.max(0, limit - used);

  return {
    used,
    limit,
    remaining,
    open: used < limit,
  };
}
