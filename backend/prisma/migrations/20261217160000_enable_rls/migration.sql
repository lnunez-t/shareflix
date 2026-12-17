-- Supabase expose automatiquement le schéma public via son « Data API » (PostgREST), avec les rôles
-- anon / authenticated. ShareFlix n'utilise pas cette API : on active Row Level Security sur toutes
-- les tables SANS aucune policy, ce qui refuse tout accès passant par ces rôles.
--
-- L'API ShareFlix n'est pas concernée : elle se connecte avec le propriétaire des tables (postgres),
-- que RLS ne restreint pas (pas de FORCE ROW LEVEL SECURITY). Hors Supabase, cette migration est sans effet.
--
-- ⚠️ Une table ajoutée plus tard n'aura pas RLS : ajouter « ALTER TABLE … ENABLE ROW LEVEL SECURITY »
-- dans sa migration (le Security Advisor de Supabase le signale).
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
