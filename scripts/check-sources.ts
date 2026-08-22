/**
 * Vérifie chaque scraper sans toucher à la base.
 *   npx tsx scripts/check-sources.ts
 *   npx tsx scripts/check-sources.ts dcmp
 */
import { runAllSources } from '../src/lib/sources/index';
import { scoreTender } from '../src/lib/scoring';
import { deadlineLabel } from '../src/lib/dates';

async function main() {
  const only = process.argv.slice(2);
  const results = await runAllSources(only.length ? only : undefined);

  for (const result of results) {
    const header = `${result.source}  (${result.durationMs} ms)`;
    if (!result.ok) {
      console.log(`\n❌ ${header}\n   ${result.error}`);
      continue;
    }

    const scored = result.items
      .map((item) => ({ item, ...scoreTender(item) }))
      .sort((a, b) => b.score - a.score);

    const relevant = scored.filter((entry) => entry.score >= 20);
    console.log(`\n✅ ${header} — ${result.items.length} avis, ${relevant.length} pertinents`);

    for (const entry of scored.slice(0, 6)) {
      console.log(
        `   [${String(entry.score).padStart(3)}] ${entry.item.title.slice(0, 88)}` +
          `\n         ${deadlineLabel(entry.item.deadline)} · ${entry.tags.join(', ') || 'aucun tag'}`,
      );
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
