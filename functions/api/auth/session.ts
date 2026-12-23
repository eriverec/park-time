import {
  appendAuthCookies,
  authenticateRequest,
  getRegistrationQuota,
} from "../../_lib/auth";
import { jsonResponse, type Env } from "../../_lib/env";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const [auth, quota] = await Promise.all([
      authenticateRequest(request, env),
      getRegistrationQuota(env),
    ]);

    const headers = new Headers();
    if (auth?.refreshedJwt) {
      appendAuthCookies(headers, request, { jwt: auth.refreshedJwt });
    }

    if (!auth) {
      return jsonResponse({ authenticated: false, user: null, quota }, 200);
    }

    return jsonResponse(
      { authenticated: true, user: auth.user, quota },
      200,
      headers
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al verificar sesión.";
    return jsonResponse({ error: message }, 500);
  }
};
