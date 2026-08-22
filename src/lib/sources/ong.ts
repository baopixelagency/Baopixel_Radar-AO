import { scrapeFeed } from './feed';
import type { Source } from './types';

/**
 * PFONGUE (plate-forme des ONG européennes au Sénégal) publie sur un flux SPIP
 * qui mélange appels d'offres et offres d'emploi : on ne garde que les premiers.
 * C'est la source la plus proche du profil BaoPixel — c'est là qu'on trouve les
 * « production d'une vidéo de capitalisation » et autres marchés SENEMI.
 */
export const pfongueSource: Source = {
  id: 'pfongue',
  label: 'PFONGUE (ONG européennes)',
  homepage: 'https://pfongue.org/',
  enabled: true,
  scrape: () =>
    scrapeFeed({
      source: 'pfongue',
      sourceLabel: 'PFONGUE (ONG européennes)',
      url: 'https://pfongue.org/spip.php?page=backend',
      titleFilter: /appel\s*(à|a|d)\s*(offres?|candidatures?|manifestation)|consultation|termes de référence|\bTDR\b|prestataire/i,
    }),
};
