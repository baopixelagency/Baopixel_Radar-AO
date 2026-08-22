import { parseAnnouncement } from '../src/lib/parse-pasted';
import { scoreTender } from '../src/lib/scoring';

const SAMPLES: Record<string, string> = {
  'Post LinkedIn': `🚨 APPEL D'OFFRES 🚨

ONG Village Pilote recrute un prestataire pour la production d'une série de 5 vidéos
documentaires sur ses activités de réinsertion à Dakar.

Budget indicatif : 4 500 000 FCFA
Date limite de dépôt des offres : 15/09/2026
Dossier à envoyer à : appels.offres@villagepilote.org
Plus d'infos : https://villagepilote.org/ao-2026-video

#appeldoffres #senegal #video`,

  'Mail sec': `Objet : Consultation pour refonte du site web et identité visuelle

Bonjour,

L'Agence Sénégalaise de Promotion Touristique lance une consultation
restreinte pour la refonte de son site internet et la création d'une
nouvelle charte graphique.

Les offres doivent parvenir au plus tard le 30 septembre 2026.
Contact : 77 123 45 67`,

  'Texte minimal': `Recherche photographe pour couverture événement 12/09/2026 Dakar`,
};

for (const [label, raw] of Object.entries(SAMPLES)) {
  const parsed = parseAnnouncement(raw);
  const { score, tags } = scoreTender({
    source: 'manuel',
    sourceLabel: 'Ajout manuel',
    title: parsed.title,
    description: parsed.description,
    deadline: parsed.deadline,
    organization: parsed.organization,
  });

  console.log(`\n=== ${label}`);
  console.log(`  titre      : ${parsed.title}`);
  console.log(`  organisme  : ${parsed.organization ?? '—'}`);
  console.log(`  deadline   : ${parsed.deadline ?? '—'}`);
  console.log(`  contact    : ${parsed.contact ?? '—'}`);
  console.log(`  budget     : ${parsed.budgetText ?? '—'}`);
  console.log(`  url        : ${parsed.url ?? '—'}`);
  console.log(`  score      : ${score}  [${tags.join(', ')}]`);
}
