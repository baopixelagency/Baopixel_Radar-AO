import { dcmpSource } from './dcmp';
import { pfongueSource } from './ong';
import { senoffreSource } from './senoffre';
import { marchesDuSenegalSource } from './marchesdusenegal';
import { tedSource } from './ted';
import { undpSource } from './undp';
import { ungmSource } from './ungm';
import { artpSource } from './artp';
import { enabelSource } from './enabel';
import type { Source, SourceResult } from './types';

export const SOURCES: Source[] = [
  tedSource,
  undpSource,
  ungmSource,
  dcmpSource,
  pfongueSource,
  senoffreSource,
  marchesDuSenegalSource,
  artpSource,
  enabelSource,
];

export function getSource(id: string): Source | undefined {
  return SOURCES.find((source) => source.id === id);
}

/**
 * Exécute les scrapers en parallèle. Une source qui tombe (site hors ligne,
 * markup changé) est isolée : les autres continuent, et l'échec est journalisé
 * dans ao_source_runs pour être visible depuis l'interface.
 */
export async function runAllSources(only?: string[]): Promise<SourceResult[]> {
  const selected = SOURCES.filter(
    (source) => source.enabled && (!only?.length || only.includes(source.id)),
  );

  return Promise.all(
    selected.map(async (source): Promise<SourceResult> => {
      const startedAt = Date.now();
      try {
        const items = await source.scrape();
        return { source: source.id, ok: true, items, durationMs: Date.now() - startedAt };
      } catch (error) {
        return {
          source: source.id,
          ok: false,
          items: [],
          error: error instanceof Error ? error.message : String(error),
          durationMs: Date.now() - startedAt,
        };
      }
    }),
  );
}

export type { Source, SourceResult } from './types';
