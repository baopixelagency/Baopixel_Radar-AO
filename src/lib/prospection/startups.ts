import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import type { Evidence, ScrapedCompany } from './types';

/**
 * Veille startups. Il n'existe aucun registre public des jeunes entreprises
 * sénégalaises : la plateforme officielle du Startup Act ne publie pas la liste
 * des sociétés labellisées. La presse spécialisée est donc la seule voie.
 *
 * Ce que produit cette source, ce sont des **pistes datées et sourcées**, pas
 * des fiches vérifiées : un article annonce un lancement ou une levée, à toi de
 * qualifier. Les coordonnées restent vides — elles ne seront remplies qu'après
 * constatation sur le site de l'entreprise.
 */

const FLUX = [
  { url: 'https://www.socialnetlink.org/feed/', nom: 'SocialNetLink' },
  { url: 'https://cio-mag.com/feed/', nom: 'CIO Mag' },
  { url: 'https://www.financialafrik.com/feed/', nom: 'Financial Afrik' },
] as const;

/** Signaux d'une entreprise qui démarre ou se développe. */
const SIGNAUX =
  /\b(start[- ]?up|jeune pousse|lance(?:ment|nt|)|lève|lev[ée]e de fonds|financement|s'implante|ouvre ses portes|nouvelle (?:entreprise|plateforme|application)|incub|accélérateur|seed|amorçage)\b/i;

/** Sans ancrage sénégalais, l'article ne sert à rien pour de la prospection. */
const ANCRAGE = /\b(s[ée]n[ée]gal|dakar|sal[yi]|mbour|thi[èe]s|saint[- ]louis|ziguinchor|casamance)\b/i;

function textOf(input: string): string {
  return cheerio.load(`<div>${input}</div>`)('div').text().replace(/\s+/g, ' ').trim();
}

export async function scrapeStartupNews(): Promise<ScrapedCompany[]> {
  const constateLe = new Date().toISOString();
  const leads: ScrapedCompany[] = [];

  for (const flux of FLUX) {
    let xml: string;
    try {
      xml = await fetchText(flux.url, { timeoutMs: 30_000 });
    } catch {
      // Un média hors ligne ne doit pas emporter les autres.
      continue;
    }

    const $ = cheerio.load(xml, { xmlMode: true });

    $('item').each((_, item) => {
      const $item = $(item);
      const title = textOf($item.find('title').first().text());
      const link = $item.find('link').first().text().trim();
      const summary = textOf(
        $item.find('description').first().text() || $item.find('content\\:encoded').first().text(),
      );

      if (!title || !link) return;

      const haystack = `${title} ${summary}`;
      if (!SIGNAUX.test(haystack) || !ANCRAGE.test(haystack)) return;

      const evidence: Evidence[] = [
        {
          champ: 'description',
          valeur: title,
          source: `${flux.nom} (article)`,
          url: link,
          constateLe,
        },
      ];

      leads.push({
        // Le titre de l'article, pas un nom d'entreprise : l'extraire
        // automatiquement produirait des noms faux. C'est à la qualification
        // de trancher.
        name: title.slice(0, 200),
        sector: 'Veille startup — à qualifier',
        city: null,
        address: null,
        latitude: null,
        longitude: null,
        phone: null,
        email: null,
        website: null,
        description: summary.slice(0, 1200) || null,
        origin: 'presse',
        originUrl: link,
        originRef: link,
        evidence,
      });
    });
  }

  return leads;
}
