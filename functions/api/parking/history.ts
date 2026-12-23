import { appendAuthCookies, authenticateRequest } from "../../_lib/auth";
import { getSql, jsonResponse, type Env } from "../../_lib/env";

interface HistoryInput {
  id?: string;
  startTimeMs?: number;
  endTimeMs?: number;
  durationMs?: number;
  totalCost?: number;
  presetName?: string;
  rateSummary?: string;
  note?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const auth = await authenticateRequest(request, env);
    if (!auth) {
      return jsonResponse({ error: "No autenticado." }, 401);
    }

    const body = (await request.json().catch(() => null)) as HistoryInput | null;
    if (
      !body ||
      !body.id ||
      typeof body.startTimeMs !== "number" ||
      typeof body.endTimeMs !== "number"
    ) {
      return jsonResponse({ error: "Registro de parqueo inválido." }, 400);
    }

    const sql = getSql(env);
    await sql`
      INSERT INTO public.parking_history (
        id,
        user_id,
        start_time_ms,
        end_time_ms,
        duration_ms,
        total_cost,
        preset_name,
        rate_summary,
        note
      )
      VALUES (
        ${String(body.id)},
        ${auth.user.id}::uuid,
        ${Math.floor(body.startTimeMs)},
        ${Math.floor(body.endTimeMs)},
        ${Math.floor(body.durationMs ?? Math.max(0, body.endTimeMs - body.startTimeMs))},
        ${Number(body.totalCost ?? 0)},
        ${String(body.presetName ?? "Tarifa")},
        ${String(body.rateSummary ?? "")},
        ${String(body.note ?? "")}
      )
      ON CONFLICT (id) DO NOTHING
    `;

    // Limpiar sesión activa al finalizar
    await sql`
      UPDATE public.parking_profiles
      SET active_session = NULL, updated_at = NOW()
      WHERE user_id = ${auth.user.id}::uuid
    `;

    const headers = new Headers();
    if (auth.refreshedJwt) {
      appendAuthCookies(headers, request, { jwt: auth.refreshedJwt });
    }

    return jsonResponse({ ok: true }, 201, headers);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al guardar historial.";
    return jsonResponse({ error: message }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const auth = await authenticateRequest(request, env);
    if (!auth) {
      return jsonResponse({ error: "No autenticado." }, 401);
    }

    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const all = url.searchParams.get("all");

    const sql = getSql(env);
    if (all === "true") {
      await sql`
        DELETE FROM public.parking_history
        WHERE user_id = ${auth.user.id}::uuid
      `;
    } else if (id) {
      await sql`
        DELETE FROM public.parking_history
        WHERE id = ${id} AND user_id = ${auth.user.id}::uuid
      `;
    } else {
      return jsonResponse({ error: "Especifica id o all=true." }, 400);
    }

    const headers = new Headers();
    if (auth.refreshedJwt) {
      appendAuthCookies(headers, request, { jwt: auth.refreshedJwt });
    }

    return jsonResponse({ ok: true }, 200, headers);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al eliminar historial.";
    return jsonResponse({ error: message }, 500);
  }
};
