/**
 * Vérifie la collecte d'entreprises sans toucher à la base.
 *   npx tsx scripts/check-prospection.ts hotel
 */
import { scrapeOsm, SECTEURS, type SecteurId } from '../src/lib/prospection/osm';

async function main() {
  const secteurs = (process.argv.slice(2).length
    ? process.argv.slice(2)
    : Object.keys(SECTEURS)) as SecteurId[];

  for (const secteur of secteurs) {
    try {
      const entreprises = await scrapeOsm(secteur);
      const avecContact = entreprises.filter((e) => e.phone || e.email || e.website);

      console.log(
        `\n✅ ${SECTEURS[secteur].label} — ${entreprises.length} établissements, ` +
          `${avecContact.length} avec au moins un contact vérifié`,
      );
      for (const e of avecContact.slice(0, 5)) {
        console.log(`   ${e.name.slice(0, 34).padEnd(34)} ${e.phone ?? '—'}`);
        console.log(`      ${e.website ?? 'pas de site'} · ${e.evidence.length} preuve(s)`);
      }
    } catch (error) {
      console.log(`\n❌ ${secteur} — ${error instanceof Error ? error.message : error}`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
