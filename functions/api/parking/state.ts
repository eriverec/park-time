import { appendAuthCookies, authenticateRequest } from "../../_lib/auth";
import { getSql, jsonResponse, type Env } from "../../_lib/env";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const auth = await authenticateRequest(request, env);
    if (!auth) {
      return jsonResponse({ error: "No autenticado." }, 401);
    }

    const sql = getSql(env);

    await sql`
      INSERT INTO public.parking_profiles (user_id, email, name)
      VALUES (${auth.user.id}::uuid, ${auth.user.email}, ${auth.user.name})
      ON CONFLICT (user_id) DO NOTHING
    `;

    const [profile] = await sql`
      SELECT presets, selected_preset_id, active_session, sound_alert
      FROM public.parking_profiles
      WHERE user_id = ${auth.user.id}::uuid
    `;

    const historyRows = await sql`
      SELECT
        id,
        start_time_ms,
        end_time_ms,
        duration_ms,
        total_cost,
        preset_name,
        rate_summary,
        note
      FROM public.parking_history
      WHERE user_id = ${auth.user.id}::uuid
      ORDER BY end_time_ms DESC
      LIMIT 100
    `;

    const history = historyRows.map((row) => ({
      id: String(row.id),
      startTimeMs: Number(row.start_time_ms),
      endTimeMs: Number(row.end_time_ms),
      durationMs: Number(row.duration_ms),
      totalCost: Number(row.total_cost),
      presetName: String(row.preset_name),
      rateSummary: String(row.rate_summary),
      note: String(row.note ?? ""),
    }));

    const headers = new Headers();
    if (auth.refreshedJwt) {
      appendAuthCookies(headers, request, { jwt: auth.refreshedJwt });
    }

    return jsonResponse(
      {
        presets: Array.isArray(profile?.presets) ? profile.presets : [],
        selectedPresetId: profile?.selected_preset_id ?? "mall-estandar",
        activeSession: profile?.active_session ?? null,
        soundAlert:
          typeof profile?.sound_alert === "boolean"
            ? profile.sound_alert
            : true,
        history,
      },
      200,
      headers
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al cargar datos.";
    return jsonResponse({ error: message }, 500);
  }
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  try {
    const auth = await authenticateRequest(request, env);
    if (!auth) {
      return jsonResponse({ error: "No autenticado." }, 401);
    }

    const body = (await request.json().catch(() => null)) as {
      presets?: unknown[];
      selectedPresetId?: string;
      activeSession?: unknown | null;
      soundAlert?: boolean;
    } | null;

    if (!body || !Array.isArray(body.presets)) {
      return jsonResponse({ error: "Datos inválidos." }, 400);
    }

    const sql = getSql(env);
    await sql`
      UPDATE public.parking_profiles
      SET
        presets = ${JSON.stringify(body.presets)}::jsonb,
        selected_preset_id = ${String(body.selectedPresetId ?? "mall-estandar")},
        active_session = ${
          body.activeSession ? JSON.stringify(body.activeSession) : null
        }::jsonb,
        sound_alert = ${Boolean(body.soundAlert ?? true)},
        updated_at = NOW()
      WHERE user_id = ${auth.user.id}::uuid
    `;

    const headers = new Headers();
    if (auth.refreshedJwt) {
      appendAuthCookies(headers, request, { jwt: auth.refreshedJwt });
    }

    return jsonResponse({ ok: true }, 200, headers);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al guardar estado.";
    return jsonResponse({ error: message }, 500);
  }
};
