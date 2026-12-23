import { getRegistrationQuota } from "../../_lib/auth";
import { jsonResponse, type Env } from "../../_lib/env";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const quota = await getRegistrationQuota(env);
    return jsonResponse(quota, 200);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error al consultar cupos.";
    return jsonResponse({ error: message }, 500);
  }
};
