import * as cheerio from 'cheerio';
import { fetchText } from '../http';
import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const LISTING = 'https://www.enabel.be/public-procurement/';

/**
 * Identifiant du Sénégal dans le filtre pays du site. Sans lui, la page ne
 * sert que les dix marchés les plus récents, tous pays confondus — et aucun
 * n'était sénégalais au moment de l'écriture.
 */
const PAYS_SENEGAL = '1382';
const LISTING_SENEGAL = `${LISTING}?in_country=${PAYS_SENEGAL}`;

/**
 * Enabel, l'agence belge de coopération, conduit plusieurs programmes au
 * Sénégal et revenait constamment dans les résultats TED. Elle publie ses
 * marchés sur son propre site, sans passer systématiquement par TED : c'est
 * donc une source complémentaire, pas un doublon.
 *
 * Le filtrage géographique passe par le paramètre du site plutôt que par une
 * recherche textuelle : le champ « Country » affiché sur les fiches est peu
 * fiable, certaines y répètent le titre au lieu du pays.
 */

/**
 * Chaque fiche décrit ses métadonnées en paragraphes « Étiquette : valeur ».
 * On les lit d'un seul passage plutôt qu'un par champ, et surtout sans
 * recharger l'élément dans un nouveau document cheerio : cette approche
 * renvoyait un texte vide et faisait perdre toutes les échéances.
 */
function readFields($: cheerio.CheerioAPI, card: never): Record<string, string> {
  const champs: Record<string, string> = {};

  $(card)
    .find('p')
    .each((_, p) => {
      const texte = $(p).text().replace(/\s+/g, ' ').trim();
      const trouve = texte.match(/^([A-Za-zÀ-ÿ ]{3,24})\s*:\s*(.+)$/);
      if (trouve) champs[trouve[1].trim().toLowerCase()] = trouve[2].trim();
    });

  return champs;
}

async function scrape(): Promise<ScrapedTender[]> {
  const $ = cheerio.load(await fetchText(LISTING_SENEGAL, { timeoutMs: 45_000 }));
  const tenders: ScrapedTender[] = [];

  $('.card--tenders').each((_, card) => {
    const $card = $(card);

    const heading = $card.find('p.h5').first().text().replace(/\s+/g, ' ').trim();
    if (!heading) return;

    const champs = readFields($, card as never);

    // Un marché clos n'a plus d'intérêt commercial. Sur les dix marchés
    // sénégalais publiés, neuf le sont : sans ce filtre la source noierait le
    // radar sous des échéances passées.
    if (/clos/i.test(champs['status'] ?? '')) return;

    // « BXL-15924 – Intitulé » : la référence précède un tiret cadratin.
    const parts = heading.split(/\s+[–—-]\s+/);
    const reference = parts.length > 1 && parts[0].length < 24 ? parts[0] : null;
    const title = reference ? parts.slice(1).join(' – ') : heading;



    tenders.push({
      source: 'enabel',
      sourceLabel: 'Enabel (coopération belge)',
      externalId: reference ?? title.slice(0, 80),
      reference,
      title,
      organization: 'Enabel — Agence belge de coopération internationale',
      url: LISTING_SENEGAL,
      region: champs['country'] ?? null,
      description: champs['description'] ?? null,
      publishedAt: null,
      // L'heure suit la date ; toIsoDate ne retient que la partie utile.
      deadline: toIsoDate(champs['closing date'] ?? null),
    });
  });

  return tenders;
}

export const enabelSource: Source = {
  id: 'enabel',
  label: 'Enabel (coopération belge)',
  homepage: LISTING,
  enabled: true,
  scrape,
};
