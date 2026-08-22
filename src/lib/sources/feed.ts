import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';

type FeedConfig = {
  source: string;
  sourceLabel: string;
  url: string;
  /**
   * Certains flux mélangent appels d'offres et offres d'emploi (PFONGUE publie
   * les deux). Ce filtre s'applique au titre avant tout traitement.
   */
  titleFilter?: RegExp;
  organization?: string;
};

/**
 * Les entités des sections CDATA (SenOffre écrit `D&#039;EXPLOITATION`) ne sont
 * pas décodées par le parseur XML : il faut repasser le texte en HTML.
 */
function decodeEntities(input: string): string {
  return cheerio.load(`<span>${input}</span>`)('span').text();
}

function stripHtml(input: string): string {
  return cheerio.load(input).root().text().replace(/\s+/g, ' ').trim();
}

function cleanText(input: string): string {
  return decodeEntities(input).replace(/\s+/g, ' ').trim();
}

/** Lit un flux RSS 2.0 ou Atom. */
export async function scrapeFeed(config: FeedConfig): Promise<ScrapedTender[]> {
  const xml = await fetchText(config.url);
  const $ = cheerio.load(xml, { xmlMode: true });

  const nodes = $('item').length ? $('item') : $('entry');
  const tenders: ScrapedTender[] = [];

  nodes.each((_, node) => {
    const $node = $(node);
    const title = cleanText($node.find('title').first().text());
    if (!title) return;
    if (config.titleFilter && !config.titleFilter.test(title)) return;

    // RSS met l'URL dans <link>, Atom dans l'attribut href.
    const link =
      $node.find('link').first().text().trim() ||
      $node.find('link[rel="alternate"]').attr('href') ||
      $node.find('link').attr('href') ||
      null;

    const rawDescription =
      $node.find('description').first().text() ||
      $node.find('summary').first().text() ||
      $node.find('content\\:encoded').first().text() ||
      $node.find('content').first().text() ||
      '';

    const date =
      $node.find('dc\\:date').first().text() ||
      $node.find('pubDate').first().text() ||
      $node.find('updated').first().text() ||
      $node.find('published').first().text() ||
      '';

    const description = stripHtml(decodeEntities(rawDescription));

    tenders.push({
      source: config.source,
      sourceLabel: config.sourceLabel,
      externalId: $node.find('guid').first().text().trim() || link,
      title,
      url: link,
      description: description.slice(0, 2000) || null,
      organization: config.organization ?? null,
      publishedAt: toIsoDate(date),
      // Les flux n'exposent pas la date limite : elle est parfois dans le texte.
      deadline: extractDeadline(`${title} ${description}`),
    });
  });

  return tenders;
}

/** Cherche « date limite : 22 août 2026 », « avant le 30/09/2026 »… */
export function extractDeadline(text: string): string | null {
  const patterns = [
    /(?:date limite|dépôt des offres|clôture|deadline|avant le|au plus tard le)[^.\n]{0,40}?(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{4})/i,
    /(?:date limite|dépôt des offres|clôture|deadline|avant le|au plus tard le)[^.\n]{0,40}?(\d{1,2}\s+\p{L}+\s+\d{4})/iu,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      const iso = toIsoDate(match[1]);
      if (iso) return iso;
    }
  }
  return null;
}
