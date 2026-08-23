const MOIS_FR: Record<string, string> = {
  janvier: '01', fevrier: '02', mars: '03', avril: '04', mai: '05', juin: '06',
  juillet: '07', aout: '08', septembre: '09', octobre: '10', novembre: '11', decembre: '12',
};

/**
 * Résout un nom de mois français, complet ou abrégé. L'ARTP écrit « 16 avr
 * 2026 » ou « 17 jan 2026 » : sans reconnaissance des abréviations, ces dates
 * étaient perdues sans le moindre signal, et l'avis se retrouvait sans
 * échéance — donc impossible à prioriser.
 *
 * La résolution par préfixe n'accepte qu'une correspondance unique : « jui »
 * désigne aussi bien juin que juillet, et deviner serait pire que renoncer.
 */
function moisFrancais(token: string): string | null {
  if (MOIS_FR[token]) return MOIS_FR[token];
  if (token.length < 3) return null;

  const candidats = Object.entries(MOIS_FR).filter(([nom]) => nom.startsWith(token));
  return candidats.length === 1 ? candidats[0][1] : null;
}

/** Convertit une date en ISO yyyy-mm-dd, ou null si illisible. */
export function toIsoDate(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;

  // jj/mm/aaaa ou jj-mm-aaaa
  const fr = raw.match(/(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})/);
  if (fr) {
    const [, d, m, y] = fr;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // aaaa-mm-jj
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];

  // « 12 août 2026 », « 16 avr 2026 »
  const normalized = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const litteral = normalized.match(/(\d{1,2})\s+([a-z]+)\.?\s+(\d{4})/);
  if (litteral) {
    const mois = moisFrancais(litteral[2]);
    if (mois) return `${litteral[3]}-${mois}-${litteral[1].padStart(2, '0')}`;
  }

  // « 25-Aug-26 » : format des portails onusiens, mois anglais abrégé et
  // année sur deux chiffres. Sans traitement explicite, Date() en tire une
  // année aberrante.
  const MOIS_EN: Record<string, string> = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
  };
  const anglais = normalized.match(/(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-](\d{2,4})/);
  if (anglais) {
    const mois = MOIS_EN[anglais[2]];
    if (mois) {
      const brut = Number(anglais[3]);
      const annee = brut > 999 ? brut : brut < 70 ? 2000 + brut : 1900 + brut;
      return `${annee}-${mois}-${anglais[1].padStart(2, '0')}`;
    }
  }

  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);

  return null;
}

/** Nombre de jours entre aujourd'hui et la date (négatif = échu). */
export function daysUntil(isoDate: string | null | undefined): number | null {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00Z`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((target - todayUtc) / 86_400_000);
}

export function formatFrDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

/** « dans 12 j », « demain », « échu depuis 3 j ». */
export function deadlineLabel(isoDate: string | null | undefined): string {
  const days = daysUntil(isoDate);
  if (days === null) return 'Date limite inconnue';
  if (days < 0) return `Échu depuis ${Math.abs(days)} j`;
  if (days === 0) return "Dernier jour aujourd'hui";
  if (days === 1) return 'Demain';
  return `Dans ${days} j`;
}
