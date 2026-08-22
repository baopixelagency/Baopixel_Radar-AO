import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from './supabase/admin';
import { scoreTender } from './scoring';
import { runAllSources } from './sources';
import type { ScrapedTender } from './types';

/**
 * Clé de rapprochement inter-sources : les agrégateurs privés republient les
 * avis du portail DCMP sous un titre légèrement reformaté (casse, accents,
 * ponctuation). On compare donc une forme réduite du titre.
 */
export function titleKeyOf(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 12)
    .join(' ');
}

function fingerprintOf(tender: ScrapedTender): string {
  return `${tender.source}:${tender.externalId ?? titleKeyOf(tender.title)}`;
}

export type IngestReport = {
  source: string;
  ok: boolean;
  found: number;
  inserted: number;
  durationMs: number;
  error?: string;
};

type IngestOptions = {
  only?: string[];
  /**
   * Client à utiliser pour écrire. Le cron n'a pas de session et passe donc par
   * la clé de service ; une collecte lancée depuis l'interface réutilise la
   * session de l'utilisateur, ce qui évite d'exiger cette clé pour démarrer.
   */
  client?: SupabaseClient;
};

/**
 * Collecte toutes les sources actives et écrit le résultat en base.
 * Les colonnes du pipeline (statut, notes) ne sont jamais écrasées : une
 * collecte ne doit pas effacer le travail commercial déjà fait sur un avis.
 */
export async function ingestAllSources(options: IngestOptions = {}): Promise<IngestReport[]> {
  const { only, client } = options;
  const supabase = client ?? createAdminClient();
  const results = await runAllSources(only);

  // Un seul aller-retour pour connaître ce qui existe déjà.
  const { data: existing, error: readError } = await supabase
    .from('ao_tenders')
    .select('fingerprint, title_key');

  if (readError) throw new Error(`Lecture des avis existants impossible : ${readError.message}`);

  const knownFingerprints = new Set((existing ?? []).map((row) => row.fingerprint));
  const knownTitleKeys = new Set(
    (existing ?? []).map((row) => row.title_key).filter((key): key is string => Boolean(key)),
  );

  const reports: IngestReport[] = [];

  for (const result of results) {
    if (!result.ok) {
      reports.push({
        source: result.source,
        ok: false,
        found: 0,
        inserted: 0,
        durationMs: result.durationMs,
        error: result.error,
      });
      continue;
    }

    const rows = [];
    for (const tender of result.items) {
      const fingerprint = fingerprintOf(tender);
      const titleKey = titleKeyOf(tender.title);

      // Doublon inter-sources : un autre portail a déjà publié cet avis.
      if (!knownFingerprints.has(fingerprint) && knownTitleKeys.has(titleKey)) continue;

      const { score, reasons, tags } = scoreTender(tender);
      knownTitleKeys.add(titleKey);

      rows.push({
        fingerprint,
        title_key: titleKey,
        source: tender.source,
        source_label: tender.sourceLabel,
        external_id: tender.externalId ?? null,
        reference: tender.reference ?? null,
        url: tender.url ?? null,
        title: tender.title,
        organization: tender.organization ?? null,
        category: tender.category ?? null,
        procedure_type: tender.procedureType ?? null,
        region: tender.region ?? null,
        description: tender.description ?? null,
        budget_text: tender.budgetText ?? null,
        contact: tender.contact ?? null,
        published_at: tender.publishedAt ?? null,
        deadline: tender.deadline ?? null,
        score,
        score_reasons: reasons,
        tags,
      });
    }

    const newCount = rows.filter((row) => !knownFingerprints.has(row.fingerprint)).length;

    if (rows.length) {
      const { error: writeError } = await supabase
        .from('ao_tenders')
        .upsert(rows, { onConflict: 'fingerprint' });

      if (writeError) {
        reports.push({
          source: result.source,
          ok: false,
          found: result.items.length,
          inserted: 0,
          durationMs: result.durationMs,
          error: `Écriture impossible : ${writeError.message}`,
        });
        continue;
      }

      rows.forEach((row) => knownFingerprints.add(row.fingerprint));
    }

    reports.push({
      source: result.source,
      ok: true,
      found: result.items.length,
      inserted: newCount,
      durationMs: result.durationMs,
    });
  }

  // Le journal est secondaire : s'il échoue, les avis sont déjà enregistrés et
  // la collecte ne doit pas être signalée en erreur. Mais l'échec doit se voir,
  // sinon un droit manquant reste invisible.
  const { error: logError } = await supabase.from('ao_source_runs').insert(
    reports.map((report) => ({
      source: report.source,
      ok: report.ok,
      items_found: report.found,
      items_new: report.inserted,
      duration_ms: report.durationMs,
      error: report.error ?? null,
    })),
  );

  if (logError) {
    return [
      ...reports,
      {
        source: 'journal',
        ok: false,
        found: 0,
        inserted: 0,
        durationMs: 0,
        error: `Journalisation impossible : ${logError.message}`,
      },
    ];
  }

  return reports;
}
