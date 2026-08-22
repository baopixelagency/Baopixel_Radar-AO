-- BaoPixel Veille AO — schéma
-- À exécuter une fois dans Supabase : Dashboard > SQL Editor > New query > coller > Run
-- Réutilise le projet Supabase existant de Facturation : même login pour les deux apps.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Avis collectés
-- ---------------------------------------------------------------------------
create table if not exists public.ao_tenders (
  id              uuid primary key default gen_random_uuid(),

  -- empreinte de dédoublonnage (source + identifiant ou titre normalisé)
  fingerprint     text not null unique,

  -- titre normalisé : les agrégateurs privés republient les avis du DCMP, ce
  -- qui produit des doublons inter-sources que fingerprint ne détecte pas.
  title_key       text,

  source          text not null,              -- 'dcmp', 'pfongue', 'senoffre'…
  source_label    text not null,              -- libellé affiché
  external_id     text,                       -- id chez la source (idmarket…)
  reference       text,                       -- n° d'avis
  url             text,

  title           text not null,
  organization    text,                       -- autorité contractante
  category        text,
  procedure_type  text,                       -- mode de passation
  region          text,
  description     text,
  budget_text     text,
  contact         text,

  published_at    date,
  deadline        date,

  score           integer not null default 0,
  score_reasons   jsonb   not null default '[]'::jsonb,
  tags            text[]  not null default '{}',

  -- pipeline commercial
  status          text not null default 'nouveau'
                  check (status in ('nouveau','a_etudier','go','soumis','gagne','perdu','ignore')),
  status_changed_at timestamptz,
  notes           text,

  is_manual       boolean not null default false,
  raw             jsonb,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists ao_tenders_deadline_idx on public.ao_tenders (deadline);
create index if not exists ao_tenders_score_idx    on public.ao_tenders (score desc);
create index if not exists ao_tenders_status_idx   on public.ao_tenders (status);
create index if not exists ao_tenders_source_idx   on public.ao_tenders (source);
create index if not exists ao_tenders_title_key_idx on public.ao_tenders (title_key);

-- updated_at automatique
create or replace function public.ao_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end $$;

drop trigger if exists ao_tenders_touch on public.ao_tenders;
create trigger ao_tenders_touch before update on public.ao_tenders
  for each row execute function public.ao_touch_updated_at();

-- ---------------------------------------------------------------------------
-- Journal d'exécution des scrapers (pour voir quelle source est cassée)
-- ---------------------------------------------------------------------------
create table if not exists public.ao_source_runs (
  id           bigserial primary key,
  source       text not null,
  ran_at       timestamptz not null default now(),
  ok           boolean not null,
  items_found  integer not null default 0,
  items_new    integer not null default 0,
  duration_ms  integer,
  error        text
);

create index if not exists ao_source_runs_ran_at_idx on public.ao_source_runs (ran_at desc);

-- ---------------------------------------------------------------------------
-- RLS : outil interne mono-agence. Tout utilisateur authentifié a accès.
-- Le cron écrit avec la service_role key, qui contourne RLS.
-- ---------------------------------------------------------------------------
alter table public.ao_tenders     enable row level security;
alter table public.ao_source_runs enable row level security;

drop policy if exists ao_tenders_read on public.ao_tenders;
create policy ao_tenders_read on public.ao_tenders
  for select to authenticated using (true);

drop policy if exists ao_tenders_write on public.ao_tenders;
create policy ao_tenders_write on public.ao_tenders
  for all to authenticated using (true) with check (true);

drop policy if exists ao_source_runs_read on public.ao_source_runs;
create policy ao_source_runs_read on public.ao_source_runs
  for select to authenticated using (true);

-- Une collecte lancée depuis l'interface s'exécute sous la session de
-- l'utilisateur : sans droit d'insertion, elle ne pourrait pas se journaliser.
drop policy if exists ao_source_runs_write on public.ao_source_runs;
create policy ao_source_runs_write on public.ao_source_runs
  for insert to authenticated with check (true);
