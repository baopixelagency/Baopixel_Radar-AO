import Link from 'next/link';
import { fetchPipeline, SchemaMissingError } from '@/lib/queries';
import { SetupNotice } from '@/components/SetupNotice';
import { DeadlinePill } from '@/components/DeadlinePill';
import { PIPELINE_COLUMNS, STATUS_LABELS } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function PipelinePage() {
  let tenders;
  try {
    tenders = await fetchPipeline();
  } catch (error) {
    if (error instanceof SchemaMissingError) return <SetupNotice />;
    throw error;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Pipeline</h1>
        <p className="mt-1 text-sm text-gris">
          {tenders.length} dossiers engagés. Le statut se change depuis la fiche ou le radar.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        {PIPELINE_COLUMNS.map((column) => {
          const items = tenders.filter((tender) => tender.status === column);

          return (
            <section key={column} className="rounded-xl bg-violet-ll p-3">
              <header className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">{STATUS_LABELS[column]}</h2>
                <span className="rounded-md bg-card px-1.5 text-xs font-semibold text-gris">
                  {items.length}
                </span>
              </header>

              <div className="space-y-2">
                {items.map((tender) => (
                  <Link
                    key={tender.id}
                    href={`/avis/${tender.id}`}
                    className="bp-card block rounded-lg p-2.5 transition hover:border-violet/40"
                  >
                    <p className="line-clamp-3 text-sm leading-snug font-medium">{tender.title}</p>
                    <p className="mt-1 truncate text-xs text-gris">
                      {tender.organization ?? tender.source_label}
                    </p>
                    <div className="mt-1">
                      <DeadlinePill deadline={tender.deadline} />
                    </div>
                  </Link>
                ))}

                {items.length === 0 ? (
                  <p className="px-1 py-3 text-xs text-gris-l">Rien ici.</p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
