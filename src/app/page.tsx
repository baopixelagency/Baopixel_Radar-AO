import { Suspense } from 'react';
import { Filters } from '@/components/Filters';
import { TenderCard } from '@/components/TenderCard';
import { fetchTenders, SchemaMissingError } from '@/lib/queries';
import { SetupNotice } from '@/components/SetupNotice';
import { daysUntil } from '@/lib/dates';
import type { Status } from '@/lib/types';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RadarPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  let tenders;
  try {
    tenders = await fetchTenders({
      search: first(params.q),
      source: first(params.source),
      status: (first(params.statut) as Status | 'tous') ?? 'tous',
      // Par défaut on montre tout ce qui a été collecté, trié par pertinence.
      // Un seuil élevé donnait un Radar vide alors que la base était pleine.
      minScore: Number(first(params.score) ?? 0),
      includeExpired: first(params.echus) === '1',
    });
  } catch (error) {
    if (error instanceof SchemaMissingError) return <SetupNotice />;
    throw error;
  }

  const urgent = tenders.filter((tender) => {
    const days = daysUntil(tender.deadline);
    return days !== null && days >= 0 && days <= 7;
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Radar</h1>
        <p className="mt-1 text-sm text-gris">
          {tenders.length} avis retenus
          {urgent.length > 0 ? (
            <>
              {' · '}
              <span className="font-semibold text-orange">
                {urgent.length} à échéance sous 7 jours
              </span>
            </>
          ) : null}
        </p>
      </div>

      <Suspense fallback={null}>
        <Filters />
      </Suspense>

      {tenders.length === 0 ? (
        <div className="bp-card rounded-xl p-8 text-center">
          <p className="font-medium">Aucun avis ne correspond à ces filtres.</p>
          <p className="mt-1 text-sm text-gris">
            Baissez le seuil de score, incluez les échus, ou lancez une collecte depuis l’onglet
            Sources.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {tenders.map((tender) => (
            <TenderCard key={tender.id} tender={tender} />
          ))}
        </div>
      )}
    </div>
  );
}
