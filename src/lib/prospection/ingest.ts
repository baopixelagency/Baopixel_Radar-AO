import type { SupabaseClient } from '@supabase/supabase-js';
import { scrapeOsm, SECTEURS, type SecteurId } from './osm';
import type { ScrapedCompany } from './types';

/** Nom normalisé + ville : deux fiches du même établissement se rejoignent. */
export function dedupeKeyOf(company: ScrapedCompany): string {
  const name = company.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${name}|${(company.city ?? '').toLowerCase()}`;
}

export type ProspectionReport = {
  secteur: string;
  ok: boolean;
  found: number;
  withContact: number;
  inserted: number;
  error?: string;
};

/**
 * Collecte les entreprises d'un ou plusieurs secteurs et les enregistre.
 *
 * Les colonnes de travail — statut, notes — ne sont jamais écrasées : une
 * nouvelle collecte enrichit la fiche sans effacer le suivi commercial.
 */
export async function ingestCompanies(
  client: SupabaseClient,
  secteurs: SecteurId[],
  city = 'Dakar',
): Promise<ProspectionReport[]> {
  const { data: existing } = await client.from('ao_companies').select('dedupe_key');
  const known = new Set((existing ?? []).map((row) => row.dedupe_key));

  const reports: ProspectionReport[] = [];

  for (const secteur of secteurs) {
    try {
      const companies = await scrapeOsm(secteur, city);

      // Une fiche sans aucun moyen de contact n'a pas d'usage commercial.
      const usable = companies.filter((c) => c.phone || c.email || c.website);

      const rows = usable.map((company) => ({
        dedupe_key: dedupeKeyOf(company),
        name: company.name,
        sector: company.sector,
        city: company.city,
        address: company.address,
        latitude: company.latitude,
        longitude: company.longitude,
        phone: company.phone,
        email: company.email,
        website: company.website,
        description: company.description,
        origin: company.origin,
        origin_url: company.originUrl,
        origin_ref: company.originRef,
        evidence: company.evidence,
        verified_at: new Date().toISOString(),
      }));

      const newCount = rows.filter((row) => !known.has(row.dedupe_key)).length;

      if (rows.length) {
        const { error } = await client
          .from('ao_companies')
          .upsert(rows, { onConflict: 'dedupe_key' });
        if (error) throw new Error(error.message);
        rows.forEach((row) => known.add(row.dedupe_key));
      }

      reports.push({
        secteur: SECTEURS[secteur].label,
        ok: true,
        found: companies.length,
        withContact: usable.length,
        inserted: newCount,
      });
    } catch (error) {
      reports.push({
        secteur: SECTEURS[secteur].label,
        ok: false,
        found: 0,
        withContact: 0,
        inserted: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return reports;
}
