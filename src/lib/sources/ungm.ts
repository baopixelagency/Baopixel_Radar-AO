import * as cheerio from 'cheerio';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const SEARCH_URL = 'https://www.ungm.org/Public/Notice/Search';

/**
 * Le marché global des Nations unies. Sa page publique est rendue en
 * JavaScript, mais l'endpoint de recherche qu'elle interroge accepte un POST
 * JSON et renvoie directement les lignes en HTML.
 *
 * Les agences onusiennes achètent régulièrement de la production audiovisuelle
 * et des campagnes, et raisonnent souvent à l'échelle régionale : un marché
 * attribué depuis Abidjan ou Bamako peut se tourner à Dakar. D'où la
 * sous-région entière plutôt que le seul Sénégal.
 */
const PAYS = {
  Senegal: 2472,
  Mali: 2418,
  'Burkina Faso': 2324,
  "Côte d'Ivoire": 2341,
  Guinée: 2378,
  'Guinée-Bissau': 2379,
  Mauritanie: 2422,
  Gambie: 2367,
  Niger: 2442,
  Togo: 2494,
  Bénin: 2314,
  'Cap-Vert': 2329,
} as const;

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

async function searchCountry(countryId: number): Promise<string> {
  const response = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-requested-with': 'XMLHttpRequest',
      referer: 'https://www.ungm.org/Public/Notice',
      'user-agent': UA,
    },
    body: JSON.stringify({
      PageIndex: 0,
      PageSize: 50,
      Title: '',
      Description: '',
      Reference: '',
      PublishedFrom: '',
      PublishedTo: '',
      DeadlineFrom: '',
      DeadlineTo: '',
      Countries: [countryId],
      Agencies: [],
      NoticeTypes: [],
      SortField: 'DatePublished',
      SortAscending: false,
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) throw new Error(`UNGM a répondu ${response.status}`);
  return response.text();
}

/** « 31-Aug-2026 10:00 (GMT 0.00) 8.64 » : on ne garde que la date. */
function cleanDate(raw: string | undefined): string | null {
  if (!raw) return null;
  return toIsoDate(raw.split(/\s+/)[0] ?? null);
}

function parseRows(html: string, country: string): ScrapedTender[] {
  const $ = cheerio.load(html);
  const tenders: ScrapedTender[] = [];

  $('[data-noticeid]').each((_, row) => {
    const $row = $(row);
    const noticeId = $row.attr('data-noticeid');
    if (!noticeId) return;

    const cellText = (selector: string) =>
      $row.find(selector).first().text().replace(/\s+/g, ' ').replace('Open in a new window', '').trim();

    const title = cellText('.resultTitle');
    if (!title) return;

    // Les colonnes sans classe dédiée portent les dates ; elles arrivent dans
    // l'ordre échéance puis publication.
    const plainCells = $row
      .find('[role="cell"]')
      .map((__, cell) => $(cell).text().replace(/\s+/g, ' ').trim())
      .get();

    const deadlineCell = plainCells.find((value) => /\d{1,2}-[A-Za-z]{3}-\d{4}/.test(value));
    const publishedCell = plainCells
      .filter((value) => /^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(value))
      .pop();

    // Les classes de cellules ne sont pas stables d'une ligne à l'autre :
    // `.resultInfo1` porte tantôt le numéro d'avis, tantôt la date limite.
    // Une valeur qui ressemble à une date n'est pas une référence.
    const candidateReference = cellText('.resultInfo1');
    const reference =
      candidateReference && !/\d{1,2}-[A-Za-z]{3}-\d{4}|GMT/.test(candidateReference)
        ? candidateReference
        : null;

    tenders.push({
      source: 'ungm',
      sourceLabel: 'UNGM — Nations unies',
      externalId: noticeId,
      reference,
      title,
      organization: cellText('.resultAgency') || 'Nations unies',
      region: country,
      url: `https://www.ungm.org/Public/Notice/${noticeId}`,
      publishedAt: cleanDate(publishedCell),
      deadline: cleanDate(deadlineCell),
    });
  });

  return tenders;
}

/**
 * La liste ne porte que le titre. La description vit sur la fiche, sous un
 * bloc « Description », et elle compte double : un intitulé vague comme
 * « Recrutement d'un consultant » ne révèle son objet que dans le corps.
 */
async function fetchDescription(noticeId: string): Promise<string | null> {
  const response = await fetch(`https://www.ungm.org/Public/Notice/${noticeId}`, {
    headers: { 'user-agent': UA },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) return null;

  const $ = cheerio.load(await response.text());
  let description: string | null = null;

  $('.ungm-list-item').each((_, item) => {
    const $item = $(item);
    if ($item.find('.title').first().text().trim() !== 'Description') return;
    const text = $item.find('.title').first().next().text().replace(/\s+/g, ' ').trim();
    if (text) description = text.slice(0, 4000);
  });

  return description;
}

/** Exécute `worker` sur `items` avec une concurrence bornée. */
async function mapWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (cursor < items.length) await worker(items[cursor++]);
    }),
  );
}

/** Plafond de fiches consultées, pour borner la durée de la collecte. */
const MAX_DESCRIPTIONS = 45;

async function scrape(): Promise<ScrapedTender[]> {
  const entries = Object.entries(PAYS);
  const collected: ScrapedTender[] = [];

  // Séquentiel volontairement : l'endpoint est sensible aux rafales, et douze
  // requêtes d'une seconde restent largement dans le budget du cron.
  for (const [country, id] of entries) {
    try {
      collected.push(...parseRows(await searchCountry(id), country));
    } catch {
      // Un pays qui échoue ne doit pas emporter les onze autres.
    }
  }

  // Un même avis régional est publié pour plusieurs pays.
  const unique = new Map<string, ScrapedTender>();
  for (const tender of collected) {
    const existing = unique.get(tender.externalId!);
    if (existing) {
      existing.region = `${existing.region}, ${tender.region}`;
      continue;
    }
    unique.set(tender.externalId!, tender);
  }

  const tenders = [...unique.values()];

  // On ne charge la description que des avis encore ouverts : les échus ne
  // seront de toute façon pas retenus, et chaque fiche coûte une requête.
  const today = new Date().toISOString().slice(0, 10);
  const open = tenders
    .filter((tender) => !tender.deadline || tender.deadline >= today)
    .slice(0, MAX_DESCRIPTIONS);

  await mapWithConcurrency(open, 4, async (tender) => {
    try {
      tender.description = await fetchDescription(tender.externalId!);
    } catch {
      // La description est un bonus : l'avis reste exploitable sans elle.
    }
  });

  return tenders;
}

export const ungmSource: Source = {
  id: 'ungm',
  label: 'UNGM — Nations unies',
  homepage: 'https://www.ungm.org/Public/Notice',
  enabled: true,
  scrape,
};
