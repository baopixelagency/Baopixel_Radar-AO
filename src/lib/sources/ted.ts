import { toIsoDate } from '../dates';
import type { ScrapedTender } from '../types';
import type { Source } from './types';

const SEARCH_URL = 'https://api.ted.europa.eu/v3/notices/search';

/**
 * TED publie les marchés financés par l'Union européenne, dont ceux menés au
 * Sénégal par la GIZ, Enabel ou les délégations.
 *
 * Rendement mesuré sur 2024-2026 : 168 avis mentionnant le Sénégal, dont trois
 * environ relèvent du métier de BaoPixel. C'est peu, mais l'API est officielle
 * et ne casse pas, la collecte coûte une seconde, et un seul marché européen
 * de communication rembourse largement la source. À garder pour ce qu'elle est
 * — un billet de loterie bon marché, pas un flux régulier.
 */

/** Fenêtre de collecte : au-delà, le marché est presque toujours clos. */
const LOOKBACK_DAYS = 150;

/**
 * Uniquement des avis de mise en concurrence. Les `can-*` sont des avis
 * d'attribution : le marché est déjà donné, ils n'ont aucune valeur ici.
 */
const NOTICE_TYPES = ['cn-standard', 'cn-social', 'cn-desg'];

type Multilingual = Record<string, string[] | string> | string | undefined;

/** Les champs texte de TED sont multilingues ; on privilégie le français. */
function pickLanguage(value: Multilingual): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;

  for (const lang of ['fra', 'eng', 'MUL']) {
    const found = value[lang];
    if (!found) continue;
    return Array.isArray(found) ? (found[0] ?? null) : found;
  }

  const first = Object.values(value)[0];
  if (!first) return null;
  return Array.isArray(first) ? (first[0] ?? null) : first;
}

/**
 * TED formate ses titres « Pays – Catégorie CPV – Intitulé réel ». Garder la
 * chaîne entière noierait le scoring sous des mots parasites, et afficherait
 * « Allemagne – … » comme titre d'un marché sénégalais.
 */
function splitTitle(raw: string): { title: string; category: string | null } {
  const parts = raw
    .split(/\s+[–—-]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length >= 3) {
    return { title: parts.slice(2).join(' – '), category: parts[1] };
  }
  if (parts.length === 2) {
    return { title: parts[1], category: parts[1] };
  }
  return { title: raw, category: null };
}

type TedNotice = {
  'publication-number'?: string;
  'publication-date'?: string;
  'notice-title'?: Multilingual;
  'buyer-name'?: Multilingual;
  'notice-type'?: string;
  'deadline-receipt-tender-date-lot'?: string[] | string;
};

function firstDeadline(value: string[] | string | undefined): string | null {
  if (!value) return null;
  const raw = Array.isArray(value) ? value.slice().sort()[0] : value;
  return toIsoDate(raw ?? null);
}

async function scrape(): Promise<ScrapedTender[]> {
  const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, '');

  const response = await fetch(SEARCH_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      // La recherche plein texte l'emporte sur `place-of-performance IN (SEN)` :
      // les bailleurs déclarent souvent leur propre pays comme lieu d'exécution,
      // ce qui masquait la moitié des marchés sénégalais.
      query: [
        'FT ~ ("Sénégal")',
        `publication-date >= ${since}`,
        `notice-type IN (${NOTICE_TYPES.join(' ')})`,
      ].join(' AND '),
      limit: 250,
      fields: [
        'notice-title',
        'publication-date',
        'buyer-name',
        'notice-type',
        'deadline-receipt-tender-date-lot',
      ],
    }),
    signal: AbortSignal.timeout(40_000),
  });

  if (!response.ok) {
    throw new Error(`TED a répondu ${response.status}`);
  }

  const payload = (await response.json()) as { notices?: TedNotice[] };

  return (payload.notices ?? []).flatMap((notice): ScrapedTender[] => {
    const rawTitle = pickLanguage(notice['notice-title']);
    const reference = notice['publication-number'];
    if (!rawTitle || !reference) return [];

    const { title, category } = splitTitle(rawTitle);

    return [
      {
        source: 'ted',
        sourceLabel: 'TED — Union européenne',
        externalId: reference,
        reference,
        title,
        category,
        organization: pickLanguage(notice['buyer-name']),
        procedureType: notice['notice-type'] ?? null,
        url: `https://ted.europa.eu/fr/notice/${reference}`,
        publishedAt: toIsoDate(notice['publication-date']?.slice(0, 10) ?? null),
        deadline: firstDeadline(notice['deadline-receipt-tender-date-lot']),
      },
    ];
  });
}

export const tedSource: Source = {
  id: 'ted',
  label: 'TED — Union européenne',
  homepage: 'https://ted.europa.eu/',
  enabled: true,
  scrape,
};
