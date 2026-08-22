import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const BASE = 'https://artp.sn';
const LISTING = `${BASE}/espace-professionnels/appels-d-offres`;

/**
 * L'ARTP régule les télécoms et les postes : elle achète surtout des sondes de
 * mesure, des licences et du matériel réseau.
 *
 * Rendement mesuré sur ses 88 avis publiés : un seul relève du métier de
 * BaoPixel — une sélection d'agence de communication. La source est conservée
 * parce qu'elle coûte une requête et qu'elle capte ce marché-là quand il
 * revient, pas parce qu'elle alimente un flux.
 */
async function scrape(): Promise<ScrapedTender[]> {
  // Comme le portail DCMP, artp.sn présente un certificat que Node refuse.
  const $ = cheerio.load(await fetchText(LISTING, { insecure: true, timeoutMs: 45_000 }));
  const seen = new Set<string>();
  const tenders: ScrapedTender[] = [];

  $('a[href*="/espace-professionnels/appels-d-offres/"]').each((_, anchor) => {
    const $anchor = $(anchor);
    const href = $anchor.attr('href');
    const title = $anchor.text().replace(/\s+/g, ' ').trim();

    // Le listing répète chaque lien (titre puis « lire la suite ») ; seul le
    // libellé complet nous intéresse.
    if (!href || title.length < 25) return;

    const slug = href.split('/').pop();
    if (!slug || seen.has(slug)) return;
    seen.add(slug);

    // La date se trouve dans la carte parente, au format français.
    const cardText = $anchor.closest('article, .card, .views-row').text();
    const publishedAt = toIsoDate(cardText.match(/\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/)?.[0] ?? null);

    tenders.push({
      source: 'artp',
      sourceLabel: 'ARTP',
      externalId: slug,
      title,
      organization: 'Autorité de Régulation des Télécommunications et des Postes (ARTP)',
      url: href.startsWith('http') ? href : `${BASE}${href}`,
      publishedAt,
      deadline: null,
    });
  });

  return tenders;
}

export const artpSource: Source = {
  id: 'artp',
  label: 'ARTP',
  homepage: LISTING,
  enabled: true,
  scrape,
};
