import type { Evidence, ScrapedCompany } from './types';

const OVERPASS = 'https://overpass-api.de/api/interpreter';

/**
 * OpenStreetMap est la seule source d'entreprises à la fois gratuite, vérifiable
 * et légalement stockable : la licence ODbL autorise la réutilisation, à
 * condition de citer la source — ce que fait le champ `evidence`.
 *
 * Google Places couvre bien mieux le terrain, mais ses conditions interdisent
 * de conserver durablement les coordonnées récupérées, ce qui le rend
 * inadapté au socle d'une base de prospection que l'on garde des mois.
 *
 * Couverture constatée sur Dakar : une soixantaine d'hôtels, dont un sur six
 * porte un téléphone. C'est partiel, mais ce qui s'y trouve est réel.
 */

/** Familles d'établissements que BaoPixel peut démarcher. */
export const SECTEURS = {
  hotel: { tags: ['tourism=hotel', 'tourism=guest_house'], label: 'Hôtellerie' },
  restaurant: { tags: ['amenity=restaurant', 'amenity=cafe'], label: 'Restauration' },
  entreprise: { tags: ['office=company', 'office=it', 'office=consulting'], label: 'Entreprises & bureaux' },
  commerce: { tags: ['shop=boutique', 'shop=clothes', 'shop=furniture'], label: 'Commerce' },
  sante: { tags: ['amenity=clinic', 'amenity=dentist'], label: 'Santé' },
} as const;

export type SecteurId = keyof typeof SECTEURS;

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

function buildQuery(tags: readonly string[], city: string): string {
  const clauses = tags
    .flatMap((tag) => {
      const [key, value] = tag.split('=');
      return [`  node["${key}"="${value}"](area.zone);`, `  way["${key}"="${value}"](area.zone);`];
    })
    .join('\n');

  return `[out:json][timeout:90];
area["name"="${city}"]["boundary"="administrative"]->.zone;
(
${clauses}
);
out tags center 400;`;
}

/**
 * Overpass est une ressource publique partagée : elle renvoie régulièrement des
 * 504 quand elle est chargée. Deux tentatives espacées suffisent en pratique.
 */
async function askOverpass(query: string): Promise<OverpassElement[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 4_000 * attempt));

    const response = await postOverpass(query);
    if (response.ok) {
      const payload = (await response.json()) as { elements?: OverpassElement[] };
      return payload.elements ?? [];
    }
    // 429 et 504 signalent une surcharge passagère ; le reste est définitif.
    if (response.status !== 504 && response.status !== 429) {
      throw new Error(`Overpass a répondu ${response.status}`);
    }
  }
  throw new Error('Overpass reste surchargé après trois tentatives');
}

function postOverpass(query: string) {
  return fetch(OVERPASS, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      // Overpass renvoie 406 aux clients qui ne s'identifient pas.
      'user-agent': 'BaoPixel-RadarAO/1.0 (veille commerciale; contact@baopixel.com)',
    },
    body: new URLSearchParams({ data: query }).toString(),
    signal: AbortSignal.timeout(120_000),
  });
}

export async function scrapeOsm(secteur: SecteurId, city = 'Dakar'): Promise<ScrapedCompany[]> {
  const { tags, label } = SECTEURS[secteur];
  const elements = await askOverpass(buildQuery(tags, city));
  const constateLe = new Date().toISOString();

  return elements.flatMap((element): ScrapedCompany[] => {
    const t = element.tags ?? {};
    const name = t.name?.trim();
    // Un établissement sans nom n'est pas démarchable.
    if (!name) return [];

    const originUrl = `https://www.openstreetmap.org/${element.type}/${element.id}`;
    const phone = t.phone ?? t['contact:phone'] ?? null;
    const email = t.email ?? t['contact:email'] ?? null;
    const website = t.website ?? t['contact:website'] ?? null;

    const address =
      [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' ') || null;

    // Chaque donnée retenue est tracée : c'est la garantie qu'aucun contact
    // n'a été deviné.
    const evidence: Evidence[] = (
      [
        ['phone', phone],
        ['email', email],
        ['website', website],
        ['address', address],
      ] as const
    )
      .filter(([, value]) => Boolean(value))
      .map(([champ, valeur]) => ({
        champ,
        valeur: valeur as string,
        source: 'OpenStreetMap',
        url: originUrl,
        constateLe,
      }));

    return [
      {
        name,
        sector: label,
        city,
        address,
        latitude: element.lat ?? element.center?.lat ?? null,
        longitude: element.lon ?? element.center?.lon ?? null,
        phone,
        email,
        website,
        // Pas de description inventée : seulement ce que la carte décrit.
        description: t.description ?? null,
        origin: 'osm',
        originUrl,
        originRef: `${element.type}/${element.id}`,
        evidence,
      },
    ];
  });
}
