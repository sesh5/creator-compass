-- What each person looked up, kept for 30 days. Only that person can read or delete it.
CREATE TABLE IF NOT EXISTS public.search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('lookup', 'suggest', 'channel')),
  query text NOT NULL CHECK (char_length(query) BETWEEN 1 AND 400),
  results jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS search_history_user_time
  ON public.search_history (user_id, created_at DESC);

ALTER TABLE public.search_history ENABLE ROW LEVEL SECURITY;

-- Signed-out visitors have no access at all, before any row rule is even checked.
REVOKE ALL ON public.search_history FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.search_history TO authenticated;
GRANT ALL ON public.search_history TO service_role;

DROP POLICY IF EXISTS "Read own search history" ON public.search_history;
CREATE POLICY "Read own search history" ON public.search_history
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Add own search history" ON public.search_history;
CREATE POLICY "Add own search history" ON public.search_history
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND (
      project_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_id AND p.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Delete own search history" ON public.search_history;
CREATE POLICY "Delete own search history" ON public.search_history
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

-- Entries older than 30 days are removed every night, also for people who never come back.
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule(
  'purge-search-history',
  '17 3 * * *',
  $$DELETE FROM public.search_history WHERE created_at < now() - interval '30 days'$$
);

NOTIFY pgrst, 'reload schema';
