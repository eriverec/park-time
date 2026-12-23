import {
  appendClearAuthCookies,
  NEON_SESSION_COOKIE_NAME,
  parseCookies,
} from "../../_lib/auth";
import { jsonResponse, type Env } from "../../_lib/env";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const cookies = parseCookies(request);
  const neonSession = cookies[NEON_SESSION_COOKIE_NAME];

  if (neonSession) {
    const authOrigin = new URL(env.NEON_AUTH_URL).origin;
    await fetch(`${env.NEON_AUTH_URL}/sign-out`, {
      method: "POST",
      headers: {
        Origin: authOrigin,
        Cookie: neonSession,
      },
    }).catch(() => {});
  }

  const headers = new Headers();
  appendClearAuthCookies(headers, request);
  return jsonResponse({ ok: true }, 200, headers);
};
