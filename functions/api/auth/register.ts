import {
  appendAuthCookies,
  extractNeonSessionCookie,
  getRegistrationQuota,
  mintNeonJwt,
} from "../../_lib/auth";
import { getSql, jsonResponse, type Env } from "../../_lib/env";

interface RegisterBody {
  name?: string;
  email?: string;
  password?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const body = (await request.json().catch(() => ({}))) as RegisterBody;
    const name = (body.name ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (name.length < 2) {
      return jsonResponse(
        { error: "Ingresa tu nombre (al menos 2 caracteres)." },
        400
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: "Ingresa un correo electrónico válido." }, 400);
    }
    if (password.length < 8) {
      return jsonResponse(
        { error: "La contraseña debe tener al menos 8 caracteres." },
        400
      );
    }

    // 1. Verificar límite estricto de 20 usuarios registrados ANTES de llamar a Neon Auth
    const quota = await getRegistrationQuota(env);
    if (!quota.open) {
      return jsonResponse(
        {
          error: `Cupo lleno: solo se permiten hasta ${quota.limit} usuarios registrados.`,
          code: "USER_LIMIT_REACHED",
          quota,
        },
        403
      );
    }

    // 2. Registrar en Neon Auth
    const authOrigin = new URL(env.NEON_AUTH_URL).origin;
    const signUpRes = await fetch(`${env.NEON_AUTH_URL}/sign-up/email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: authOrigin,
      },
      body: JSON.stringify({ name, email, password }),
    });

    const signUpData = (await signUpRes.json().catch(() => ({}))) as {
      user?: { id: string; email: string; name: string };
      message?: string;
      code?: string;
    };

    if (!signUpRes.ok || !signUpData.user?.id) {
      const rawMsg = (signUpData.message ?? "").toLowerCase();
      const friendly =
        rawMsg.includes("already exists") || rawMsg.includes("exist")
          ? "Este correo ya está registrado. Intenta iniciar sesión."
          : signUpData.message || "No se pudo completar el registro.";
      return jsonResponse({ error: friendly }, signUpRes.status || 400);
    }

    const user = {
      id: signUpData.user.id,
      email: signUpData.user.email,
      name: signUpData.user.name || name,
    };

    // 3. Crear perfil en PostgreSQL (el trigger también garantiza máximo 20 usuarios en concurrencia)
    const sql = getSql(env);
    try {
      await sql`
        INSERT INTO public.parking_profiles (user_id, email, name)
        VALUES (${user.id}::uuid, ${user.email}, ${user.name})
        ON CONFLICT (user_id) DO NOTHING
      `;
    } catch (dbErr) {
      // Si falló por condición de carrera al usuario #20, revertir usuario en Neon Auth
      await sql`DELETE FROM neon_auth."session" WHERE "userId" = ${user.id}::uuid`.catch(() => {});
      await sql`DELETE FROM neon_auth."account" WHERE "userId" = ${user.id}::uuid`.catch(() => {});
      await sql`DELETE FROM neon_auth."user" WHERE id = ${user.id}::uuid`.catch(() => {});

      const msg = dbErr instanceof Error ? dbErr.message : "";
      if (msg.includes("USER_LIMIT_REACHED")) {
        const updatedQuota = await getRegistrationQuota(env);
        return jsonResponse(
          {
            error: `Cupo lleno: solo se permiten hasta ${updatedQuota.limit} usuarios registrados.`,
            code: "USER_LIMIT_REACHED",
            quota: updatedQuota,
          },
          403
        );
      }
      throw dbErr;
    }

    // 4. Emitir JWT firmado por Neon Auth y guardar cookies HttpOnly
    const neonSession = extractNeonSessionCookie(signUpRes);
    const jwt = neonSession ? await mintNeonJwt(neonSession, env) : null;

    const headers = new Headers();
    appendAuthCookies(headers, request, { jwt, neonSession });

    const updatedQuota = await getRegistrationQuota(env);
    return jsonResponse({ user, quota: updatedQuota }, 201, headers);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error inesperado en el registro.";
    return jsonResponse({ error: message }, 500);
  }
};
