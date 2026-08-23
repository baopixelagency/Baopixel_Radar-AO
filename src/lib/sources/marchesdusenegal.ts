import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const BASE = 'https://marchesdusenegal.com';

/**
 * Agrégateur qui republie notamment les avis du portail DCMP : les doublons
 * inter-sources sont attendus et filtrés à l'insertion via title_key.
 *
 * Le listing n'affiche qu'une seule date par carte, dans un badge sans
 * libellé — et c'est la date de **publication**, pas l'échéance. La date
 * limite ne figure que sur la fiche détail. La première version prenait le
 * badge pour une échéance quand le format numérique matchait, et n'en
 * trouvait aucune le reste du temps : 5 % de couverture.
 */

/** Le site répond vite ; on peut charger toutes les fiches sans le brusquer. */
const CONCURRENCY = 4;

/** Enregistrements de démonstration laissés en production par le site. */
const FICHES_DE_TEST = /^(english|french|test-semantic)-tender$/;

/**
 * Un plan de passation annonce un marché à venir : il n'a pas d'échéance, et
 * c'est normal. Sans cette distinction, ces fiches passent pour des avis dont
 * la date aurait été perdue.
 */
const PLAN_DE_PASSATION = /^ppm[-:]/i;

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
 * L'échéance vit sur la fiche détail, sous deux écritures selon l'origine de
 * l'avis : « Date limite le 04 Septembre 2026 » pour les annonces propres au
 * site, et « Date limite ven 14/07/2023 - 11:00 » pour celles reprises du
 * portail public, où un jour de semaine précède une date numérique.
 */
async function fetchDeadline(url: string): Promise<string | null> {
  const $ = cheerio.load(await fetchText(url, { timeoutMs: 30_000 }));
  const text = $.root().text().replace(/\s+/g, ' ');

  // Deux éléments facultatifs et indépendants : la particule (« le », « : »)
  // et le jour abrégé. Les lier rendrait le jour obligatoire dès qu'une
  // particule est présente, et « Date limite le 04 Septembre » échouerait.
  const PREFIXE = String.raw`(?:\s*(?:le|:|[-–]))?\s*(?:(?:lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?)?\s*`;
  const LITTERALE = String.raw`\d{1,2}\s+\p{L}+\.?\s+\d{4}`;
  const NUMERIQUE = String.raw`\d{1,2}[/.-]\d{1,2}[/.-]\d{4}`;

  for (const etiquette of ['date limite', String.raw`date d['’]expiration`]) {
    const motif = new RegExp(`${etiquette}${PREFIXE}(${LITTERALE}|${NUMERIQUE})`, 'iu');
    const trouve = text.match(motif);
    if (trouve) {
      const iso = toIsoDate(trouve[1]);
      if (iso) return iso;
    }
  }

  return null;
}

async function scrape(): Promise<ScrapedTender[]> {
  const $ = cheerio.load(await fetchText(`${BASE}/tenders`, { timeoutMs: 40_000 }));
  const tenders: ScrapedTender[] = [];

  $('h3.tender-title a[href^="/tenders/"]').each((_, anchor) => {
    const $anchor = $(anchor);
    const title = $anchor.text().replace(/\s+/g, ' ').trim();
    const href = $anchor.attr('href');
    if (!title || !href) return;

    const slug = href.replace('/tenders/', '');
    if (FICHES_DE_TEST.test(slug)) return;

    const $card = $anchor.closest('div.card-premium');
    const cardText = $card.text().replace(/\s+/g, ' ').trim();

    // Le badge porte la date de publication, en toutes lettres.
    const published = cardText.match(/(\d{1,2}\s+\p{L}+\.?\s+\d{4})/u)?.[1] ?? null;

    tenders.push({
      source: 'marchesdusenegal',
      sourceLabel: 'Marchés du Sénégal',
      externalId: slug,
      title,
      url: `${BASE}${href}`,
      organization: $card.find('span.truncate').first().text().trim() || null,
      category: $card.find('span.tender-source').first().text().trim() || null,
      procedureType:
        PLAN_DE_PASSATION.test(slug) || PLAN_DE_PASSATION.test(title)
          ? 'Plan de passation — marché à venir, sans échéance publiée'
          : null,
      publishedAt: toIsoDate(published),
      deadline: null,
    });
  });

  // L'échéance n'existe que sur la fiche. Inutile de la charger pour un plan
  // de passation, qui n'en comporte pas par nature.
  const aInterroger = tenders.filter((t) => !t.procedureType);

  await mapWithConcurrency(aInterroger, CONCURRENCY, async (tender) => {
    try {
      tender.deadline = await fetchDeadline(tender.url!);
    } catch {
      // Une fiche inaccessible laisse l'avis sans échéance plutôt que de
      // faire tomber la source entière.
    }
  });

  return tenders;
}

export const marchesDuSenegalSource: Source = {
  id: 'marchesdusenegal',
  label: 'Marchés du Sénégal',
  homepage: BASE,
  enabled: true,
  scrape,
};
