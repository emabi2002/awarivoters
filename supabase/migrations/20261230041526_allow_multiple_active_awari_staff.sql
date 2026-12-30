-- The initial single-user pilot has been replaced by scoped staff roles.
-- Keep the user_id primary key and all role and location checks.
DO $migration$
BEGIN
  IF to_regprocedure('public.awari_set_access(uuid,text,boolean,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Install scoped staff access before enabling multiple active accounts';
  END IF;
END $migration$;
DROP INDEX IF EXISTS public.awari_single_active_staff_pilot;
