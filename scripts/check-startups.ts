import { scrapeStartupNews } from '../src/lib/prospection/startups';

async function main() {
  const leads = await scrapeStartupNews();
  console.log(`${leads.length} piste(s) retenue(s)\n`);
  for (const lead of leads.slice(0, 12)) {
    console.log(' •', lead.name.slice(0, 100));
    console.log('   ', lead.evidence[0]?.source, '·', lead.originUrl?.slice(0, 78));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
