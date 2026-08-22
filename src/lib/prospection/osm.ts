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
 * Couverture constatée : 306 restaurants à Dakar dont 39 joignables, 212
 * établissements sur la Petite Côte dont 58. C'est partiel, mais réel.
 */

/**
 * Zones de prospection, définies par emprise géographique plutôt que par nom
 * de commune : les limites administratives d'OpenStreetMap sont incomplètes au
 * Sénégal, et « Saly » n'existe pas comme zone interrogeable.
 * Ordre : sud, ouest, nord, est.
 */
export const ZONES = {
  dakar: { label: 'Dakar et banlieue', bbox: [14.60, -17.60, 14.92, -17.10] },
  'petite-cote': {
    label: 'Petite Côte (Saly, Mbour, Somone, Nianing, Joal)',
    bbox: [14.10, -17.15, 14.60, -16.80],
  },
  thies: { label: 'Thiès', bbox: [14.62, -17.15, 14.98, -16.75] },
  'saint-louis': { label: 'Saint-Louis', bbox: [15.90, -16.60, 16.12, -16.35] },
  casamance: { label: 'Casamance (Ziguinchor, Cap Skirring)', bbox: [12.30, -16.80, 12.90, -16.20] },
} as const;

export type ZoneId = keyof typeof ZONES;

/**
 * Familles d'établissements démarchables. Les valeurs sont des expressions
 * régulières OpenStreetMap : une seule clause par clé, ce qui garde les
 * requêtes courtes — Overpass tombe en 504 sur les requêtes trop lourdes.
 */
export const SECTEURS = {
  hotel: {
    label: 'Hôtellerie & hébergement',
    tags: { tourism: 'hotel|guest_house|resort|hostel|chalet|apartment' },
  },
  restaurant: {
    label: 'Restauration & bars',
    tags: { amenity: 'restaurant|cafe|bar|fast_food|nightclub|ice_cream' },
  },
  entreprise: {
    label: 'Entreprises & bureaux',
    tags: {
      office:
        'company|it|consulting|advertising_agency|marketing|telecommunication|logistics|engineer|architect|research',
    },
  },
  commerce: {
    label: 'Commerce & boutiques',
    tags: {
      shop: 'boutique|clothes|jewelry|furniture|electronics|mobile_phone|supermarket|car|bakery|florist|shoes|cosmetics',
    },
  },
  beaute: {
    label: 'Beauté & bien-être',
    tags: { shop: 'hairdresser|beauty|massage', leisure: 'fitness_centre|spa' },
  },
  sante: {
    label: 'Santé & cliniques',
    tags: { amenity: 'clinic|dentist|hospital|pharmacy|veterinary', healthcare: '.*' },
  },
  education: {
    label: 'Écoles & formation',
    tags: { amenity: 'school|college|university|language_school|driving_school|kindergarten' },
  },
  immobilier: {
    label: 'Immobilier & finance',
    tags: { office: 'estate_agent|insurance|financial|lawyer|accountant', amenity: 'bank' },
  },
  loisirs: {
    label: 'Loisirs, culture & sport',
    tags: {
      leisure: 'sports_centre|beach_resort|golf_course|water_park|marina',
      tourism: 'museum|attraction|theme_park',
      amenity: 'cinema|theatre|events_venue',
    },
  },
  associatif: {
    label: 'ONG & associations',
    tags: { office: 'ngo|association|foundation|government|diplomatic' },
  },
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

function buildQuery(secteur: SecteurId, zone: ZoneId): string {
  const [south, west, north, east] = ZONES[zone].bbox;
  const box = `${south},${west},${north},${east}`;

  const clauses = Object.entries(SECTEURS[secteur].tags)
    .flatMap(([key, pattern]) => [
      `  node["${key}"~"${pattern}"](${box});`,
      `  way["${key}"~"${pattern}"](${box});`,
    ])
    .join('\n');

  return `[out:json][timeout:120];
(
${clauses}
);
out tags center 600;`;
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

export async function scrapeOsm(secteur: SecteurId, zone: ZoneId): Promise<ScrapedCompany[]> {
  const { label } = SECTEURS[secteur];
  const elements = await askOverpass(buildQuery(secteur, zone));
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
        city: t['addr:city'] ?? ZONES[zone].label,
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
