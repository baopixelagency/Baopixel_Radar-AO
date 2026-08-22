import type { ScrapedTender } from '../types';

export type Source = {
  /** Identifiant technique stocké en base. */
  id: string;
  /** Libellé affiché dans l'interface. */
  label: string;
  /** Page d'accueil de la source, pour le lien « voir la source ». */
  homepage: string;
  /** true si la source est incluse dans la collecte automatique quotidienne. */
  enabled: boolean;
  scrape: () => Promise<ScrapedTender[]>;
};

export type SourceResult = {
  source: string;
  ok: boolean;
  items: ScrapedTender[];
  error?: string;
  durationMs: number;
};
