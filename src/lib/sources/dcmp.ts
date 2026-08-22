import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import { scoreTender } from '../scoring';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const BASE = 'https://www.marchespublics.sn';
const SEARCH_URL = `${BASE}/index.php?option=com_soffres&Itemid=143`;

/**
 * Deux chemins complémentaires, parce qu'aucun ne suffit seul :
 *
 * - la recherche par mot-clé traverse toutes les catégories, mais renvoie
 *   surtout des archives échues (elle ignore le statut) ;
 * - le parcours par catégorie avec statut=1 ne renvoie que des avis en cours,
 *   mais seulement dans les rubriques choisies.
 */
const KEYWORDS = ['communication', 'audiovisuel', 'vidéo', 'publicité', 'graphique'];

/** Rubriques où un marché adressable par BaoPixel peut atterrir. */
const ROOT_CATEGORIES = [
  '002', // Prestation de services
  '007', // Prestations intellectuelles
];

/** Le site est en Joomla latin-1 et son certificat TLS est auto-signé. */
const FETCH_OPTS = { insecure: true, charset: 'latin1' as const, timeoutMs: 75_000 };

/** Le portail répond en 20 à 60 s et se dégrade s'il est bousculé. */
const CONCURRENCY = 3;

/** Plafond de fiches détail par collecte, pour borner la durée du cron. */
const MAX_DETAIL_LOOKUPS = 25;

type Row = {
  title: string;
  publishedAt: string | null;
  deadline: string | null;
  idMarket: string | null;
  reference?: string | null;
  organization?: string | null;
};

/** Exécute `worker` sur `items` avec une concurrence bornée. */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cursor < items.length) {
        const index = cursor++;
        results[index] = await worker(items[index]);
      }
    }),
  );

  return results;
}

/**
 * Les lignes utiles portent les classes `cooltablerow` / `cooltablealt`.
 * Filtrer là-dessus est indispensable : la page imbrique ses tableaux, donc un
 * `tr` générique remonte aussi le conteneur global et son bloc <script>.
 */
function rowCells($: cheerio.CheerioAPI): string[][] {
  return $('tr.cooltablerow, tr.cooltablealt')
    .map((_, tr) => [
      $(tr)
        .find('> td')
        .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
        .get(),
    ])
    .get();
}

function idMarketOf($row: cheerio.Cheerio<never>): string | null {
  return $row.find('a[href*="idmarket="]').attr('href')?.match(/idmarket=(\d+)/)?.[1] ?? null;
}

/** Résultats de recherche : Objet | Publié le | Date limite | Détail. */
function parseSearchResults(html: string): Row[] {
  const $ = cheerio.load(html);
  const rows: Row[] = [];

  $('tr.cooltablerow, tr.cooltablealt').each((_, tr) => {
    const $tr = $(tr);
    if (!$tr.find('a[href*="idmarket="]').length) return;

    const cells = $tr
      .find('> td')
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();

    const title = cells[0]?.trim();
    if (!title) return;

    rows.push({
      title,
      publishedAt: toIsoDate(cells[1]),
      deadline: toIsoDate(cells[2]),
      idMarket: idMarketOf($tr as never),
    });
  });

  return rows;
}

/**
 * Page catégorie : Référence | Objet | Autorité | Publié le | Date limite | Détail.
 * Les lignes à deux cellules sont les sous-catégories et leur compteur.
 */
function parseCategoryPage(html: string): { rows: Row[]; subcategories: string[] } {
  const $ = cheerio.load(html);
  const rows: Row[] = [];

  $('tr.cooltablerow, tr.cooltablealt').each((_, tr) => {
    const $tr = $(tr);
    const cells = $tr
      .find('> td')
      .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
      .get();

    if (cells.length < 5) return; // ligne de sous-catégorie
    const title = cells[1]?.trim();
    if (!title) return;

    rows.push({
      title,
      reference: cells[0] || null,
      organization: cells[2] || null,
      publishedAt: toIsoDate(cells[3]),
      deadline: toIsoDate(cells[4]),
      idMarket: idMarketOf($tr as never),
    });
  });

  const subcategories = [
    ...new Set(
      $('a[href*="idcat="]')
        .map((_, a) => $(a).attr('href')?.match(/idcat=(\d+)/)?.[1] ?? null)
        .get()
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  return { rows, subcategories };
}

function categoryUrl(idcat: string, year: number): string {
  return `${BASE}/index.php?option=com_loffres&task=view&idcat=${idcat}&Itemid=104&gestion=${year}&statut=1`;
}

/** Descend l'arborescence des rubriques retenues, avis en cours uniquement. */
async function crawlCategories(): Promise<Row[]> {
  const year = new Date().getFullYear();
  const visited = new Set<string>();
  const collected: Row[] = [];
  let frontier = [...ROOT_CATEGORIES];

  // Deux niveaux suffisent : 002 > 002006 > 002006005.
  for (let depth = 0; depth < 3 && frontier.length; depth++) {
    const targets = frontier.filter((id) => !visited.has(id));
    targets.forEach((id) => visited.add(id));

    const pages = await mapWithConcurrency(targets, CONCURRENCY, async (idcat) => {
      try {
        return await fetchText(categoryUrl(idcat, year), FETCH_OPTS);
      } catch {
        return null;
      }
    });

    const next: string[] = [];
    for (const html of pages) {
      if (!html) continue;
      const { rows, subcategories } = parseCategoryPage(html);
      collected.push(...rows);
      // Ne suivre que les descendants des rubriques ciblées.
      next.push(
        ...subcategories.filter(
          (id) => !visited.has(id) && ROOT_CATEGORIES.some((root) => id.startsWith(root)),
        ),
      );
    }

    frontier = [...new Set(next)];
  }

  return collected;
}

async function searchKeywords(): Promise<Row[]> {
  const pages = await mapWithConcurrency(KEYWORDS, CONCURRENCY, async (keyword) => {
    try {
      return await fetchText(SEARCH_URL, {
        ...FETCH_OPTS,
        form: { crit: keyword, who: 'mysearch', rechercheb: 'OK' },
      });
    } catch {
      // Un mot-clé qui échoue ne doit pas faire tomber toute la source.
      return null;
    }
  });

  return pages.filter((html): html is string => Boolean(html)).flatMap(parseSearchResults);
}

/**
 * La recherche ne renvoie ni l'autorité contractante ni la référence : elles ne
 * vivent que sur la fiche détail. On ne la charge donc que pour les avis qui
 * ont déjà passé le filtre de pertinence.
 */
async function enrichFromDetail(idMarket: string): Promise<Partial<ScrapedTender>> {
  const url = `${BASE}/index.php?option=com_loffres&task=moffres&idmarket=${idMarket}&Itemid=143`;
  const $ = cheerio.load(await fetchText(url, FETCH_OPTS));

  // Colonnes : Avis n° | Objet | Mode de passation | Catégorie | Publié le | Date limite
  const detail = rowCells($).find((cells) => cells.length >= 5);
  if (!detail) return {};

  const [reference, , procedureType, category] = detail;
  return {
    reference: reference || null,
    procedureType: procedureType || null,
    category: category || null,
  };
}

async function scrape(): Promise<ScrapedTender[]> {
  const [searchRows, categoryRows] = await Promise.all([searchKeywords(), crawlCategories()]);

  // Les lignes de catégorie sont plus riches : elles gagnent en cas de doublon.
  const seen = new Map<string, Row>();
  for (const row of [...searchRows, ...categoryRows]) {
    seen.set(row.idMarket ?? row.title, row);
  }

  const today = new Date().toISOString().slice(0, 10);
  const open = [...seen.values()].filter((row) => !row.deadline || row.deadline >= today);

  const tenders = open.map(
    (row): ScrapedTender => ({
      source: 'dcmp',
      sourceLabel: 'Marchés publics (DCMP)',
      externalId: row.idMarket,
      reference: row.reference ?? null,
      organization: row.organization ?? null,
      title: row.title,
      url: row.idMarket
        ? `${BASE}/index.php?option=com_loffres&task=moffres&idmarket=${row.idMarket}&Itemid=143`
        : BASE,
      publishedAt: row.publishedAt,
      deadline: row.deadline,
    }),
  );

  // Le titre suffit à écarter l'essentiel ; on ne paie la fiche détail que pour
  // les avis qui ont une chance d'intéresser BaoPixel et à qui il manque des champs.
  const candidates = tenders
    .map((tender, index) => ({ tender, index, score: scoreTender(tender).score }))
    .filter((entry) => entry.score > 0 && entry.tender.externalId && !entry.tender.reference)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_DETAIL_LOOKUPS);

  await mapWithConcurrency(candidates, CONCURRENCY, async (entry) => {
    try {
      Object.assign(tenders[entry.index], await enrichFromDetail(entry.tender.externalId!));
    } catch {
      // La fiche détail est un bonus : on garde l'avis sans elle.
    }
  });

  return tenders;
}

export const dcmpSource: Source = {
  id: 'dcmp',
  label: 'Marchés publics (DCMP)',
  homepage: 'https://www.marchespublics.sn/',
  enabled: true,
  scrape,
};
