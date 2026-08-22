-- Module Prospection — entreprises cibles
-- À exécuter dans Supabase (SQL Editor) après supabase_schema.sql.
--
-- Principe directeur : aucune donnée sans provenance. Chaque fiche indique
-- d'où vient l'information et quand elle a été constatée. Un contact sans
-- source n'a pas sa place ici — c'est ce qui distingue cette base d'une liste
-- inventée.

create table if not exists public.ao_companies (
  id            uuid primary key default gen_random_uuid(),

  name          text not null,
  sector        text,                       -- hôtellerie, restauration, startup…
  city          text,
  address       text,
  latitude      double precision,
  longitude     double precision,

  -- Coordonnées. Chacune ne doit être remplie que si elle a été constatée
  -- quelque part : la colonne evidence dit où.
  phone         text,
  email         text,
  website       text,

  description   text,

  /**
   * Provenance de la fiche : 'osm' (OpenStreetMap), 'site' (site officiel de
   * l'entreprise), 'presse' (article daté), 'places' (Google Places),
   * 'manuel' (saisie de terrain).
   */
  origin        text not null,
  origin_url    text,
  origin_ref    text,                       -- identifiant chez la source (ex. node/123)

  /**
   * Journal de vérification, un objet par donnée constatée :
   * { champ, valeur, source, url, constate_le }.
   * C'est ce qui permet de répondre « d'où sort ce numéro ? ».
   */
  evidence      jsonb not null default '[]'::jsonb,
  verified_at   timestamptz,

  -- Pipeline commercial, distinct de celui des appels d'offres.
  status        text not null default 'a_qualifier'
                check (status in ('a_qualifier','a_contacter','contacte','rdv','client','sans_suite')),
  status_changed_at timestamptz,
  notes         text,

  -- Dédoublonnage : nom normalisé + ville.
  dedupe_key    text not null unique,

  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists ao_companies_sector_idx on public.ao_companies (sector);
create index if not exists ao_companies_status_idx on public.ao_companies (status);
create index if not exists ao_companies_city_idx   on public.ao_companies (city);

drop trigger if exists ao_companies_touch on public.ao_companies;
create trigger ao_companies_touch before update on public.ao_companies
  for each row execute function public.ao_touch_updated_at();

alter table public.ao_companies enable row level security;

drop policy if exists ao_companies_all on public.ao_companies;
create policy ao_companies_all on public.ao_companies
  for all to authenticated using (true) with check (true);
