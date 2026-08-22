import { NextResponse, type NextRequest } from 'next/server';
import { ingestAllSources } from '@/lib/ingest';
import { ingestStartupNews } from '@/lib/prospection/ingest';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

/**
 * Le portail DCMP répond en dizaines de secondes : la collecte dépasse
 * largement les 10 s par défaut. 300 s est le plafond des plans payants Vercel ;
 * en Hobby la fonction sera coupée à 60 s (voir README).
 */
export const maxDuration = 300;

/**
 * Déclenché par Vercel Cron (voir vercel.json). Vercel envoie l'en-tête
 * `Authorization: Bearer $CRON_SECRET` ; on refuse tout appel non signé pour
 * éviter qu'un tiers ne déclenche des dizaines de requêtes vers les portails.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const provided =
    request.headers.get('authorization')?.replace('Bearer ', '') ??
    request.nextUrl.searchParams.get('secret');

  if (!secret || provided !== secret) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }

  const only = request.nextUrl.searchParams.get('source')?.split(',').filter(Boolean);

  try {
    const reports = await ingestAllSources({ only: only?.length ? only : undefined });

    // La veille presse tourne avec la collecte : c'est une recherche
    // quotidienne, elle n'a de valeur que cumulée jour après jour.
    const startups = only?.length ? null : await ingestStartupNews(createAdminClient());

    return NextResponse.json({
      ranAt: new Date().toISOString(),
      reports,
      startups,
      totalNew: reports.reduce((sum, report) => sum + report.inserted, 0),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
