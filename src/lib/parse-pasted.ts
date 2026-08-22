import { toIsoDate } from './dates';
import { extractDeadline } from './sources/feed';

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2190}-\u{21FF}]/gu;

export type ParsedAnnouncement = {
  title: string;
  organization: string | null;
  deadline: string | null;
  contact: string | null;
  url: string | null;
  budgetText: string | null;
  description: string;
};

/**
 * Beaucoup d'appels d'offres n'arrivent jamais sur un portail : ils circulent en
 * post LinkedIn ou en mail. Ce parseur transforme un copier-coller brut en
 * fiche pré-remplie — l'utilisateur corrige ensuite ce qui est faux.
 *
 * Volontairement fondé sur des règles : le texte reste sous les yeux de
 * l'utilisateur dans le formulaire, donc une extraction imparfaite se corrige
 * en deux secondes.
 */
export function parseAnnouncement(raw: string): ParsedAnnouncement {
  const text = raw.replace(/\r/g, '').trim();
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    title: extractTitle(lines),
    organization: extractOrganization(text, lines),
    deadline: extractDeadline(text) ?? extractLooseDate(text),
    contact: extractContact(text),
    url: extractUrl(text),
    budgetText: extractBudget(text),
    description: text.slice(0, 4000),
  };
}

/**
 * Première ligne substantielle, débarrassée des ornements. Les posts LinkedIn
 * commencent presque toujours par une ligne purement décorative
 * (« 🚨 APPEL D'OFFRES 🚨 ») : une fois nettoyée elle devient vide, et on passe
 * simplement à la suivante.
 */
function extractTitle(lines: string[]): string {
  const noise =
    /^(objet|appel\s*(à|a|d['’])\s*(offres?|candidatures?|manifestation d['’]intérêt)|avis d['’]appel|avis de recrutement|tdr|termes de référence|recrutement)\s*[:\-–—_]*\s*/i;

  for (const line of lines) {
    const cleaned = line
      .replace(EMOJI, '')
      .replace(/^[#*•\->\s]+/, '')
      .replace(noise, '')
      .replace(/^[:\-–—\s]+/, '')
      .trim();
    if (cleaned.length >= 12 && !/^https?:\/\//i.test(cleaned)) {
      return cleaned.slice(0, 300);
    }
  }

  return lines[0]?.replace(EMOJI, '').trim().slice(0, 300) || 'Annonce sans titre';
}

function extractOrganization(text: string, lines: string[]): string | null {
  const labelled = text.match(
    /(?:organisme|structure|client|maître d['’]ouvrage|autorité contractante|émetteur|entreprise)\s*[:\-–]\s*(.+)/i,
  );
  if (labelled) return labelled[1].split('\n')[0].trim().slice(0, 200);

  // Sur LinkedIn, le nom de l'organisation précède souvent « recrute »/« lance ».
  const inline = text.match(/^(.{3,80}?)\s+(?:recrute|lance|recherche|publie)\b/im);
  if (inline) return inline[1].trim();

  // Un acronyme en capitales isolé sur sa ligne est presque toujours l'émetteur.
  const acronym = lines.find((line) => /^[A-ZÀ-Ý][A-ZÀ-Ý0-9 .&'-]{2,40}$/.test(line));
  return acronym ? acronym.trim() : null;
}

/** Dernier recours : une date isolée dans le texte, sans mot-clé de contexte. */
function extractLooseDate(text: string): string | null {
  const matches = text.match(/\d{1,2}[/\-.]\d{1,2}[/\-.]\d{4}/g);
  if (!matches?.length) return null;

  const today = new Date().toISOString().slice(0, 10);
  const future = matches
    .map((match) => toIsoDate(match))
    .filter((iso): iso is string => Boolean(iso) && iso! >= today)
    .sort();

  return future[0] ?? null;
}

function extractContact(text: string): string | null {
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/)?.[0];
  const phone = text.match(/(?:\+221|00221)?[\s.-]?(?:7[0678])[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}/)?.[0];
  return [email, phone?.trim()].filter(Boolean).join(' · ') || null;
}

function extractUrl(text: string): string | null {
  return text.match(/https?:\/\/[^\s<>"')]+/)?.[0] ?? null;
}

function extractBudget(text: string): string | null {
  const amount = text.match(
    /(\d[\d\s.,]{2,})\s*(?:f\s?cfa|fcfa|xof|francs?\s?cfa|€|eur|usd|\$)/i,
  );
  return amount ? amount[0].replace(/\s+/g, ' ').trim() : null;
}
