import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const BASE = 'https://artp.sn';
const LISTING = `${BASE}/espace-professionnels/appels-d-offres`;

/**
 * L'ARTP régule les télécoms et les postes : elle achète surtout des sondes de
 * mesure, des licences et du matériel réseau. La source est conservée parce
 * qu'elle coûte une requête et capte les rares marchés de communication de
 * l'autorité, pas parce qu'elle alimente un flux.
 *
 * Le listing porte une date par avis, et c'est la **date limite de dépôt** —
 * le libellé du site le dit explicitement (« Date limite : »). La prendre pour
 * une date de publication, comme le faisait la première version, privait tous
 * ces avis d'échéance : impossible alors de les prioriser, alors même que
 * l'information était là.
 *
 * L'ARTP ne publie nulle part la date de parution, ni sur le listing ni sur la
 * fiche détail. `publishedAt` reste donc vide, ce qui est exact.
 */
async function scrape(): Promise<ScrapedTender[]> {
  // Comme le portail DCMP, artp.sn présente un certificat que Node refuse.
  const $ = cheerio.load(await fetchText(LISTING, { insecure: true, timeoutMs: 60_000 }));
  const seen = new Set<string>();
  const tenders: ScrapedTender[] = [];

  $('article.node--type-appel-d-offre').each((_, article) => {
    const $article = $(article);

    const $link = $article.find('h3.card-title a[href*="appels-d-offres/"]').first();
    const href = $link.attr('href');
    const title = $link.text().replace(/\s+/g, ' ').trim();
    if (!href || !title) return;

    const slug = href.split('/').filter(Boolean).pop();
    if (!slug || seen.has(slug)) return;
    seen.add(slug);

    // « 07 oct 2026 » : mois français abrégé, géré par toIsoDate.
    const deadline = toIsoDate($article.find('.date-ao').first().text().trim());

    tenders.push({
      source: 'artp',
      sourceLabel: 'ARTP',
      externalId: slug,
      title,
      organization: 'Autorité de Régulation des Télécommunications et des Postes (ARTP)',
      url: href.startsWith('http') ? href : `${BASE}${href}`,
      publishedAt: null,
      deadline,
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
