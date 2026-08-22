import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const BASE = 'https://marchesdusenegal.com';

/**
 * Agrégateur qui republie notamment les avis du portail DCMP : les doublons
 * inter-sources sont attendus et filtrés à l'insertion via title_key.
 */
async function scrape(): Promise<ScrapedTender[]> {
  const html = await fetchText(`${BASE}/tenders`, { timeoutMs: 40_000 });
  const $ = cheerio.load(html);
  const tenders: ScrapedTender[] = [];

  $('h3.tender-title a[href^="/tenders/"]').each((_, anchor) => {
    const $anchor = $(anchor);
    const title = $anchor.text().replace(/\s+/g, ' ').trim();
    const href = $anchor.attr('href');
    if (!title || !href) return;

    // Les métadonnées vivent dans la carte parente, pas dans le titre.
    const $card = $anchor.closest('div.card-premium');
    const cardText = $card.text().replace(/\s+/g, ' ').trim();

    const originalSource = $card.find('span.tender-source').first().text().trim() || null;
    const organization = $card.find('span.truncate').first().text().trim() || null;

    const dates = cardText.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];

    tenders.push({
      source: 'marchesdusenegal',
      sourceLabel: 'Marchés du Sénégal',
      externalId: href.replace('/tenders/', ''),
      title,
      url: `${BASE}${href}`,
      organization,
      category: originalSource,
      // Deux dates sur la carte : publication puis date limite.
      publishedAt: toIsoDate(dates[0] ?? null),
      deadline: toIsoDate(dates[1] ?? null),
    });
  });

  return tenders;
}

export const marchesDuSenegalSource: Source = {
  id: 'marchesdusenegal',
  label: 'Marchés du Sénégal',
  homepage: 'https://marchesdusenegal.com/',
  enabled: true,
  scrape,
};
