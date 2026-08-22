-- Correctif à exécuter dans Supabase (SQL Editor) sur une base déjà créée.
-- Inclus dans supabase_schema.sql pour les nouvelles installations.
--
-- ao_source_runs n'avait qu'une policy de lecture : une collecte lancée depuis
-- l'interface s'exécute sous la session de l'utilisateur et ne pouvait donc pas
-- journaliser son passage. Le cron, lui, utilise la clé de service et contourne
-- RLS, ce qui masquait le problème.

drop policy if exists ao_source_runs_write on public.ao_source_runs;
create policy ao_source_runs_write on public.ao_source_runs
  for insert to authenticated with check (true);
