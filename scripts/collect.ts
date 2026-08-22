/**
 * Collecte quotidienne, exécutée par GitHub Actions.
 *
 * Elle ne passe pas par Vercel : le portail DCMP répond en 60 à 95 s, au-delà
 * de ce qu'une fonction Hobby autorise. Les scrapers étant du Node ordinaire,
 * les faire tourner dans un runner évite la contrainte entièrement, et Vercel
 * n'a plus qu'à servir l'interface.
 *
 *   SUPABASE_SERVICE_ROLE_KEY=... npx tsx scripts/collect.ts
 */
import { createClient } from '@supabase/supabase-js';
import { ingestAllSources } from '../src/lib/ingest';
import { ingestStartupNews } from '../src/lib/prospection/ingest';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Variable d'environnement manquante : ${name}`);
    process.exit(1);
  }
  return value;
}

async function main() {
  const supabase = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const startedAt = Date.now();
  console.log(`Collecte démarrée — ${new Date().toISOString()}`);

  const reports = await ingestAllSources({ client: supabase });

  let failures = 0;
  for (const report of reports) {
    if (report.ok) {
      console.log(
        `  ✅ ${report.source.padEnd(18)} ${String(report.found).padStart(4)} trouvés, ` +
          `${report.inserted} nouveaux (${Math.round(report.durationMs / 1000)} s)`,
      );
    } else {
      failures++;
      console.log(`  ❌ ${report.source.padEnd(18)} ${report.error}`);
    }
  }

  const startups = await ingestStartupNews(supabase);
  console.log(
    startups.ok
      ? `  ✅ veille startups   ${startups.found} pistes, ${startups.inserted} nouvelles`
      : `  ❌ veille startups   ${startups.error}`,
  );

  const total = reports.reduce((sum, report) => sum + report.inserted, 0);
  console.log(
    `\nTerminé en ${Math.round((Date.now() - startedAt) / 1000)} s — ` +
      `${total} nouveaux avis, ${failures} source(s) en échec sur ${reports.length}.`,
  );

  // Une source qui tombe est normale et déjà journalisée ; on ne fait échouer
  // le job que si tout est tombé, ce qui trahit un vrai problème.
  if (failures === reports.length) {
    console.error('Toutes les sources ont échoué.');
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
