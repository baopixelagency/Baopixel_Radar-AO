export const STATUSES = [
  'nouveau',
  'a_etudier',
  'go',
  'soumis',
  'gagne',
  'perdu',
  'ignore',
] as const;

export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  nouveau: 'Nouveau',
  a_etudier: 'À étudier',
  go: 'Go',
  soumis: 'Soumis',
  gagne: 'Gagné',
  perdu: 'Perdu',
  ignore: 'Ignoré',
};

/** Colonnes du tableau pipeline, dans l'ordre d'avancement. */
export const PIPELINE_COLUMNS: Status[] = ['a_etudier', 'go', 'soumis', 'gagne', 'perdu'];

/** Un avis tel que produit par un scraper, avant scoring et insertion. */
export type ScrapedTender = {
  source: string;
  sourceLabel: string;
  externalId?: string | null;
  reference?: string | null;
  url?: string | null;
  title: string;
  organization?: string | null;
  category?: string | null;
  procedureType?: string | null;
  region?: string | null;
  description?: string | null;
  budgetText?: string | null;
  contact?: string | null;
  publishedAt?: string | null; // ISO yyyy-mm-dd
  deadline?: string | null; // ISO yyyy-mm-dd
  raw?: unknown;
};

/** Une ligne de la table ao_tenders. */
export type Tender = {
  id: string;
  fingerprint: string;
  source: string;
  source_label: string;
  external_id: string | null;
  reference: string | null;
  url: string | null;
  title: string;
  organization: string | null;
  category: string | null;
  procedure_type: string | null;
  region: string | null;
  description: string | null;
  budget_text: string | null;
  contact: string | null;
  published_at: string | null;
  deadline: string | null;
  score: number;
  score_reasons: string[];
  tags: string[];
  status: Status;
  status_changed_at: string | null;
  notes: string | null;
  is_manual: boolean;
  created_at: string;
  updated_at: string;
};

export type SourceRun = {
  id: number;
  source: string;
  ran_at: string;
  ok: boolean;
  items_found: number;
  items_new: number;
  duration_ms: number | null;
  error: string | null;
};
