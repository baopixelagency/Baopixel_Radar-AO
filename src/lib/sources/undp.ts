import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const BASE = 'https://procurement-notices.undp.org';

/**
 * Le portail achats du PNUD couvre aussi les autres agences onusiennes
 * (ONU Femmes, UNOPS…), qui sous-traitent régulièrement de la vidéo, des
 * campagnes et des supports — le profil de marché qui correspond à BaoPixel.
 *
 * Sa page d'accueil n'expose ni recherche ni pagination : elle sert toujours
 * les vingt-et-un avis les plus récents, quels que soient les paramètres.
 * Comme la collecte tourne chaque jour, on finit par tout voir passer ; c'est
 * la raison pour laquelle cette source ne doit pas rester longtemps en panne.
 */

/**
 * Périmètre géographique. Attention aux motifs trop larges : « africa » attrape
 * « République Centrafricaine », ce qui faisait remonter des marchés de
 * Centrafrique. D'où des libellés explicites plutôt qu'un mot isolé.
 */
const PAYS_CIBLES =
  /s[ée]n[ée]gal|\bSEN\b|west africa|western africa|afrique de l['’]ouest|\bregional\b|\bglobal\b/i;

type Cell = { label: string; value: string };

function readCells($: cheerio.CheerioAPI, row: cheerio.Cheerio<never>): Record<string, string> {
  const cells: Cell[] = row
    .find('.vacanciesTable__cell')
    .map((_, cell) => {
      const $cell = $(cell);
      const label = $cell.find('.vacanciesTable__cell__label').text().replace(/\s+/g, ' ').trim();
      const value = $cell
        .clone()
        .children('.vacanciesTable__cell__label')
        .remove()
        .end()
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      return { label, value };
    })
    .get();

  return Object.fromEntries(cells.map(({ label, value }) => [label.toLowerCase(), value]));
}

async function scrape(): Promise<ScrapedTender[]> {
  const $ = cheerio.load(await fetchText(`${BASE}/`, { timeoutMs: 60_000 }));
  const tenders: ScrapedTender[] = [];

  $('a[href*="view_notice.cfm?notice_id="]').each((_, anchor) => {
    const $row = $(anchor) as unknown as cheerio.Cheerio<never>;
    const href = $(anchor).attr('href');
    if (!href) return;

    const fields = readCells($, $row);
    const title = fields['title'];
    if (!title) return;

    // « UNDP-SEN/SENEGAL », « UN Women Türkiye/TURKEY »… : on ne garde que ce
    // qui touche le Sénégal, l'Afrique de l'Ouest ou les marchés globaux.
    const office = fields['undp office/country'] ?? '';
    if (!PAYS_CIBLES.test(office)) return;

    // Le portail conserve des enregistrements aberrants — un avis de 2022 avec
    // une échéance en 2037. On écarte ce qui n'a manifestement plus cours.
    const publishedAt = toIsoDate(fields['posted'] ?? null);
    const cutoff = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10);
    if (publishedAt && publishedAt < cutoff) return;

    tenders.push({
      source: 'undp',
      sourceLabel: 'PNUD / agences ONU',
      externalId: href.match(/notice_id=(\d+)/)?.[1] ?? href,
      reference: fields['ref no'] || null,
      title,
      organization: office || 'Système des Nations unies',
      procedureType: fields['process'] || null,
      region: office || null,
      url: `${BASE}/${href}`,
      publishedAt,
      deadline: toIsoDate(fields['deadline'] ?? null),
    });
  });

  return tenders;
}

export const undpSource: Source = {
  id: 'undp',
  label: 'PNUD / agences ONU',
  homepage: BASE,
  enabled: true,
  scrape,
};
