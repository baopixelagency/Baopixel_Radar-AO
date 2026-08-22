import { createSupabaseServerClient } from './supabase/server';
import type { SourceRun, Status, Tender } from './types';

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
    // Un avis sans date limite connue reste affiché : c'est fréquent hors DCMP.
    query = query.or(`deadline.gte.${today},deadline.is.null`);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Lecture des avis impossible : ${error.message}`);
  return (data ?? []) as Tender[];
}

export async function fetchTender(id: string): Promise<Tender | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from('ao_tenders').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture de l'avis impossible : ${error.message}`);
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

  if (error) throw new Error(`Lecture du pipeline impossible : ${error.message}`);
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

  if (error) throw new Error(`Lecture du journal impossible : ${error.message}`);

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
