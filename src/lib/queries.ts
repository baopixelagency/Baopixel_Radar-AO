import { createSupabaseServerClient } from './supabase/server';
import type { SourceRun, Status, Tender } from './types';
import type { Company } from './prospection/types';

/**
 * Levée quand les tables ao_* n'existent pas encore : le schéma SQL n'a pas
 * été exécuté dans Supabase. Ce n'est pas une panne mais une étape
 * d'installation, et l'interface doit le dire au lieu de planter.
 */
export class SchemaMissingError extends Error {
  constructor() {
    super("Les tables ao_* sont absentes de Supabase.");
    this.name = 'SchemaMissingError';
  }
}

type SupabaseError = { code?: string; message: string };

/** PostgREST renvoie PGRST205 quand la table est introuvable dans son cache. */
function rethrow(error: SupabaseError, context: string): never {
  if (error.code === 'PGRST205' || /Could not find the table/i.test(error.message)) {
    throw new SchemaMissingError();
  }
  throw new Error(`${context} : ${error.message}`);
}

/**
 * Au-delà de ce délai, un avis sans date limite est considéré comme périmé.
 * Deux mois couvrent largement la durée de publication habituelle d'un marché.
 */
export const STALE_AFTER_DAYS = 60;

export type TenderFilters = {
  search?: string;
  source?: string;
  status?: Status | 'tous';
  minScore?: number;
  /** Inclure les avis dont la date limite est passée. */
  includeExpired?: boolean;
};

export async function fetchTenders(filters: TenderFilters = {}): Promise<Tender[]> {
  const supabase = await createSupabaseServerClient();
  const today = new Date().toISOString().slice(0, 10);

  let query = supabase
    .from('ao_tenders')
    .select('*')
    .neq('status', 'ignore')
    .order('score', { ascending: false })
    .order('deadline', { ascending: true, nullsFirst: false })
    .limit(300);

  if (filters.search) {
    const term = `%${filters.search}%`;
    query = query.or(`title.ilike.${term},organization.ilike.${term},description.ilike.${term}`);
  }
  if (filters.source && filters.source !== 'toutes') {
    query = query.eq('source', filters.source);
  }
  if (filters.status && filters.status !== 'tous') {
    query = query.eq('status', filters.status);
  }
  if (typeof filters.minScore === 'number') {
    query = query.gte('score', filters.minScore);
  }
  if (!filters.includeExpired) {
    // Un avis sans date limite n'est pas forcément ouvert : plusieurs sources
    // n'exposent pas cette date, et on se retrouve alors avec des annonces
    // vieilles de plusieurs années. À défaut de date limite, on se rabat sur la
    // date de publication et on écarte ce qui dépasse le délai de péremption.
    const staleBefore = new Date(Date.now() - STALE_AFTER_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10);

    query = query.or(
      [
        `deadline.gte.${today}`,
        `and(deadline.is.null,published_at.gte.${staleBefore})`,
        // Ni date limite ni publication : invérifiable, mais le cacher
        // silencieusement serait pire. La carte le signale.
        'and(deadline.is.null,published_at.is.null)',
      ].join(','),
    );
  }

  const { data, error } = await query;
  if (error) rethrow(error, 'Lecture des avis impossible');
  return (data ?? []) as Tender[];
}

export async function fetchTender(id: string): Promise<Tender | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('ao_tenders').select('*').eq('id', id).maybeSingle();
  if (error) rethrow(error, "Lecture de l'avis impossible");
  return (data as Tender) ?? null;
}

/** Avis engagés commercialement, pour le tableau pipeline. */
export async function fetchPipeline(): Promise<Tender[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('ao_tenders')
    .select('*')
    .in('status', ['a_etudier', 'go', 'soumis', 'gagne', 'perdu'])
    .order('deadline', { ascending: true, nullsFirst: false })
    .limit(300);

  if (error) rethrow(error, 'Lecture du pipeline impossible');
  return (data ?? []) as Tender[];
}

/** Dernière exécution connue de chaque source. */
export async function fetchLastRuns(): Promise<SourceRun[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('ao_source_runs')
    .select('*')
    .order('ran_at', { ascending: false })
    .limit(60);

  if (error) rethrow(error, 'Lecture du journal impossible');

  const runs = (data ?? []) as SourceRun[];
  const latest = new Map<string, SourceRun>();
  for (const run of runs) if (!latest.has(run.source)) latest.set(run.source, run);
  return [...latest.values()];
}

export async function countByStatus(): Promise<Record<string, number>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('ao_tenders').select('status');
  if (error) return {};

  const counts: Record<string, number> = {};
  for (const row of data ?? []) counts[row.status] = (counts[row.status] ?? 0) + 1;
  return counts;
}

export async function fetchCompanies(): Promise<Company[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('ao_companies')
    .select('*')
    // Les fiches déjà travaillées passent devant, puis l'ordre alphabétique.
    .order('status', { ascending: true })
    .order('name', { ascending: true })
    .limit(500);

  if (error) rethrow(error, 'Lecture des entreprises impossible');
  return (data ?? []) as Company[];
}
