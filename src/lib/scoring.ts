import { daysUntil } from './dates';
import type { ScrapedTender } from './types';

/**
 * Le portail DCMP publie surtout du BTP, des fournitures et du médical. L'enjeu
 * du scoring n'est pas de tout classer mais de faire remonter les quelques avis
 * réellement adressables par BaoPixel (production audiovisuelle, contenu,
 * digital, image de marque) et d'enterrer le reste.
 */

type Rule = {
  /** Étiquette affichée dans l'explication du score. */
  tag: string;
  points: number;
  patterns: RegExp[];
};

const CORE_RULES: Rule[] = [
  {
    tag: 'Production vidéo',
    points: 30,
    patterns: [
      /\bvid[ée]o/, /audiovisuel/, /\bfilm(s|er|ation)?\b/, /documentaire/,
      /captation/, /tournage/, /\bspot(s)? (tv|t[ée]l[ée]|publicitaire)/,
      /production de contenus? audiovisuel/, /r[ée]alisation de (film|vid[ée]o|reportage)/,
    ],
  },
  {
    tag: 'Photo',
    points: 22,
    patterns: [/photograph/, /\bphoto(s)?\b/, /reportage photo/, /shooting/],
  },
  {
    tag: 'Agence de communication',
    points: 30,
    patterns: [
      /agence (de|conseil en) communication/, /agence de publicit/,
      /cabinet de communication/, /consultant(e)? en communication/,
      /strat[ée]gie de communication/, /plan de communication/, /campagne de communication/,
      /communication institutionnelle/, /communication digitale/,
    ],
  },
  {
    // Filet large : « appui à la communication du projet X » n'entre dans aucun
    // motif précis mais reste adressable. Faible poids, les exclusions trient.
    tag: 'Communication (générique)',
    points: 12,
    patterns: [/\bcommunication\b/, /\bpublicit[ée]\b/, /\bm[ée]diatisation\b/, /\bvisibilit[ée]\b/],
  },
  {
    tag: 'Digital / réseaux sociaux',
    points: 25,
    patterns: [
      /r[ée]seaux sociaux/, /community manag/, /social media/, /marketing digital/,
      /animation de page/, /influenceur/, /webmarketing/,
    ],
  },
  {
    tag: 'Site web',
    points: 22,
    patterns: [
      /site (web|internet)/, /refonte du site/, /d[ée]veloppement web/,
      /plateforme (web|num[ée]rique|digitale)/, /application (web|mobile)/,
    ],
  },
  {
    tag: 'Branding / design',
    points: 20,
    patterns: [
      /identit[ée] visuelle/, /charte graphique/, /\bbranding\b/, /\blogo\b/,
      /conception graphique/, /infographie/, /motion design/, /direction artistique/,
    ],
  },
  {
    tag: 'Contenu éditorial',
    points: 15,
    patterns: [
      /production de contenus?/, /cr[ée]ation de contenus?/, /r[ée]daction/,
      /storytelling/, /capitalisation/, /podcast/, /\bmedia training\b/,
    ],
  },
  {
    tag: 'Événementiel',
    points: 12,
    patterns: [
      /[ée]v[ée]nement/, /organisation d['’]?un[e]? (atelier|s[ée]minaire|c[ée]r[ée]monie|forum)/,
      /couverture (m[ée]diatique|de l['’]?[ée]v[ée]nement)/, /sc[ée]nographie/,
    ],
  },
  {
    tag: 'Supports imprimés',
    points: 8,
    patterns: [
      /supports? de communication/, /supports? publicitaires?/, /objets publicitaires/,
      /\bflyers?\b/, /\bbrochures?\b/, /\baffiches?\b/, /\bkakemono/, /\broll[- ]?up\b/,
    ],
  },
];

/** Signaux qui disqualifient presque toujours l'avis. */
const EXCLUSION_RULES: Rule[] = [
  {
    tag: 'Travaux / BTP',
    points: -40,
    patterns: [
      /\btravaux\b/, /construction/, /r[ée]habilitation/, /\bg[ée]nie civil\b/, /\bvoirie/,
      /\bb[âa]timent/, /\bforage/, /assainissement/, /[ée]lectrification/,
    ],
  },
  {
    tag: 'Fournitures / matériel',
    points: -25,
    patterns: [
      /fourniture de (mat[ée]riel|mobilier|consommable|pi[èe]ce)/, /acquisition de v[ée]hicule/,
      /\bcarburant\b/, /\bpneumatique/, /mobilier de bureau/, /groupe [ée]lectrog[èe]ne/,
      /mat[ée]riel informatique/, /\bordinateurs?\b/,
    ],
  },
  {
    // « Communication » au sens réseau : le filet large du scoring positif
    // attrape sinon tous les marchés télécoms du portail.
    tag: 'Télécoms / infrastructure',
    points: -35,
    patterns: [
      /t[ée]l[ée]communication/, /syst[èe]me de communication/, /r[ée]seau de communication/,
      /fibre optique/, /\bfr[ée]quences?\b/, /\bVSAT\b/, /\bantennes?\b/, /\bautocommutateur/,
    ],
  },
  {
    tag: 'Santé / pharma',
    points: -30,
    patterns: [
      /produits? pharmaceutique/, /\bm[ée]dicaments?\b/, /r[ée]actifs? de laboratoire/,
      /dispositifs? m[ée]dicaux/, /\bvaccins?\b/,
    ],
  },
  {
    tag: 'Agro / élevage',
    points: -25,
    patterns: [/\bengrais\b/, /semences/, /\b[ée]levage\b/, /aliment (de|du) b[ée]tail/],
  },
  {
    tag: 'Métiers hors périmètre',
    points: -20,
    patterns: [
      /\baudit (financier|comptable)/, /\bexpert[- ]comptable/, /assurance/, /gardiennage/,
      /nettoyage/, /restauration collective/, /transit(aire)?\b/, /\bavocat\b/,
    ],
  },
];

/**
 * Composition NFC obligatoire : les motifs s'écrivent avec des accents précomposés
 * ([ée]), donc décomposer « vidéo » en « vidéo » les ferait tous échouer.
 */
function normalize(text: string): string {
  return text.toLowerCase().normalize('NFC').replace(/\s+/g, ' ');
}

export type ScoreResult = {
  score: number;
  reasons: string[];
  tags: string[];
};

/**
 * Score de 0 à 100. Le titre pèse plein tarif, la description à moitié : un avis
 * « Construction d'un lycée » qui mentionne un panneau de chantier ne doit pas
 * remonter.
 */
export function scoreTender(tender: ScrapedTender): ScoreResult {
  const title = normalize(tender.title ?? '');
  const body = normalize(
    [tender.description, tender.category, tender.procedureType].filter(Boolean).join(' '),
  );

  let score = 0;
  const reasons: string[] = [];
  const tags: string[] = [];

  for (const rule of CORE_RULES) {
    const inTitle = rule.patterns.some((p) => p.test(title));
    const inBody = !inTitle && rule.patterns.some((p) => p.test(body));
    if (!inTitle && !inBody) continue;

    const points = inTitle ? rule.points : Math.round(rule.points / 2);
    score += points;
    tags.push(rule.tag);
    reasons.push(`+${points} ${rule.tag}${inBody ? ' (description)' : ''}`);
  }

  // Sans aucun signal métier, inutile d'aller plus loin.
  if (score === 0) {
    return { score: 0, reasons: ['Aucun signal métier BaoPixel'], tags: [] };
  }

  for (const rule of EXCLUSION_RULES) {
    const hit = rule.patterns.some((p) => p.test(title)) || rule.patterns.some((p) => p.test(body));
    if (!hit) continue;
    score += rule.points;
    reasons.push(`${rule.points} ${rule.tag}`);
  }

  // Une deadline déjà passée ou intenable ne se rattrape pas.
  const days = daysUntil(tender.deadline);
  if (days !== null) {
    if (days < 0) {
      score -= 60;
      reasons.push('-60 Deadline dépassée');
    } else if (days <= 3) {
      score -= 15;
      reasons.push('-15 Deadline très serrée (≤ 3 j)');
    } else if (days >= 10 && days <= 60) {
      score += 8;
      reasons.push('+8 Délai confortable');
    }
  } else {
    // Sans date limite, l'ancienneté de publication est le seul indice. Un avis
    // de 2023 sans échéance connue est clos, quel que soit son intérêt sur le
    // papier : il ne doit pas pouvoir dominer le classement.
    const publishedDaysAgo = daysUntil(tender.publishedAt);
    if (publishedDaysAgo !== null) {
      const age = -publishedDaysAgo;
      if (age > 365) {
        score -= 70;
        reasons.push(`-70 Sans date limite, publié il y a ${age} j`);
      } else if (age > 60) {
        score -= 30;
        reasons.push(`-30 Sans date limite, publié il y a ${age} j`);
      }
    }
  }

  // Les bailleurs et ONG correspondent au profil de références de BaoPixel.
  if (/pfongue|ong|ambassade|unicef|pnud|undp|usaid|union europ|onu|banque mondiale/.test(
    normalize(tender.organization ?? tender.sourceLabel ?? ''),
  )) {
    score += 10;
    reasons.push('+10 Bailleur / ONG');
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    reasons,
    tags: [...new Set(tags)],
  };
}

/** Seuil au-dessus duquel un avis mérite d'apparaître par défaut dans la liste. */
export const SCORE_THRESHOLD = 20;
