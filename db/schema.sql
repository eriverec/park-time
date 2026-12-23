-- ParkTime EC · Esquema PostgreSQL para Neon
-- Incluye límite a nivel de base de datos de máximo 20 usuarios registrados.

CREATE TABLE IF NOT EXISTS public.parking_profiles (
  user_id UUID PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  presets JSONB NOT NULL DEFAULT '[]'::jsonb,
  selected_preset_id TEXT NOT NULL DEFAULT 'mall-estandar',
  active_session JSONB,
  sound_alert BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.parking_history (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.parking_profiles(user_id) ON DELETE CASCADE,
  start_time_ms BIGINT NOT NULL,
  end_time_ms BIGINT NOT NULL,
  duration_ms BIGINT NOT NULL,
  total_cost NUMERIC(10, 2) NOT NULL DEFAULT 0,
  preset_name TEXT NOT NULL,
  rate_summary TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parking_history_user_end
  ON public.parking_history (user_id, end_time_ms DESC);

-- Protección adicional en base de datos: impide registrar más de 20 perfiles.
CREATE OR REPLACE FUNCTION public.enforce_max_registered_users()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  current_count INTEGER;
BEGIN
  LOCK TABLE public.parking_profiles IN SHARE ROW EXCLUSIVE MODE;
  SELECT COUNT(*) INTO current_count FROM public.parking_profiles;
  IF current_count >= 20 THEN
    RAISE EXCEPTION 'USER_LIMIT_REACHED: Máximo 20 usuarios registrados permitidos.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_registered_users ON public.parking_profiles;

CREATE TRIGGER trg_enforce_max_registered_users
  BEFORE INSERT ON public.parking_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_registered_users();
