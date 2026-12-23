import {
  appendAuthCookies,
  extractNeonSessionCookie,
  getRegistrationQuota,
  mintNeonJwt,
} from "../../_lib/auth";
import { getSql, jsonResponse, type Env } from "../../_lib/env";

interface LoginBody {
  email?: string;
  password?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json().catch(() => ({}))) as LoginBody;
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return jsonResponse(
        { error: "Ingresa tu correo electrónico y contraseña." },
        400
      );
    }

    const authOrigin = new URL(env.NEON_AUTH_URL).origin;
    const signInRes = await fetch(`${env.NEON_AUTH_URL}/sign-in/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: authOrigin,
      },
      body: JSON.stringify({ email, password }),
    });

    const signInData = (await signInRes.json().catch(() => ({}))) as {
      user?: { id: string; email: string; name: string };
      message?: string;
    };

    if (!signInRes.ok || !signInData.user?.id) {
      return jsonResponse(
        { error: "Correo o contraseña incorrectos." },
        401
      );
    }

    const user = {
      id: signInData.user.id,
      email: signInData.user.email,
      name: signInData.user.name || "",
    };

    // Asegurar fila de perfil en PostgreSQL (sin superar el límite si es usuario nuevo)
    const sql = getSql(env);
    await sql`
      INSERT INTO public.parking_profiles (user_id, email, name)
      VALUES (${user.id}::uuid, ${user.email}, ${user.name})
      ON CONFLICT (user_id) DO UPDATE
      SET email = EXCLUDED.email, name = EXCLUDED.name, updated_at = NOW()
    `;

    const neonSession = extractNeonSessionCookie(signInRes);
    const jwt = neonSession ? await mintNeonJwt(neonSession, env) : null;

    const headers = new Headers();
    appendAuthCookies(headers, request, { jwt, neonSession });

    const quota = await getRegistrationQuota(env);
    return jsonResponse({ user, quota }, 200, headers);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al iniciar sesión.";
    return jsonResponse({ error: message }, 500);
  }
};
