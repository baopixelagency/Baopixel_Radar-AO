import { scrapeFeed } from './feed';
import type { Source } from './types';

/**
 * SenOffre est freemium : le détail complet est réservé aux abonnés. On se
 * limite au flux Atom public (titre, lien, résumé) et on renvoie vers le site
 * pour la suite — pas de contournement du paywall.
 */
export const senoffreSource: Source = {
  id: 'senoffre',
  label: 'SenOffre',
  homepage: 'https://senoffre.com/',
  enabled: true,
  scrape: () =>
    scrapeFeed({
      source: 'senoffre',
      sourceLabel: 'SenOffre',
      url: 'https://senoffre.com/feed',
    }),
};
