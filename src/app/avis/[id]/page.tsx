import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchTender, SchemaMissingError } from '@/lib/queries';
import { SetupNotice } from '@/components/SetupNotice';
import { StatusSelect } from '@/components/StatusSelect';
import { ScoreBadge } from '@/components/ScoreBadge';
import { DeadlinePill } from '@/components/DeadlinePill';
import { NotesEditor } from '@/components/NotesEditor';
import { formatFrDate } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default async function TenderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let tender;
  try {
    tender = await fetchTender(id);
  } catch (error) {
    if (error instanceof SchemaMissingError) return <SetupNotice />;
    throw error;
  }
  if (!tender) notFound();

  const facts: [string, string | null][] = [
    ['Autorité contractante', tender.organization],
    ['Référence', tender.reference],
    ['Source', tender.source_label],
    ['Mode de passation', tender.procedure_type],
    ['Catégorie', tender.category],
    ['Publié le', tender.published_at ? formatFrDate(tender.published_at) : null],
    ['Date limite', tender.deadline ? formatFrDate(tender.deadline) : null],
    ['Budget', tender.budget_text],
    ['Contact', tender.contact],
  ];

  return (
    <div className="space-y-5">
      <Link href="/" className="text-sm text-violet hover:underline">
        ← Retour au radar
      </Link>

      <header className="bp-card rounded-xl p-5">
        <div className="flex flex-wrap items-start gap-3">
          <ScoreBadge score={tender.score} />
          <h1 className="font-display min-w-0 flex-1 text-xl leading-snug font-extrabold">
            {tender.title}
          </h1>
          <StatusSelect id={tender.id} status={tender.status} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <DeadlinePill deadline={tender.deadline} />
          {tender.url ? (
            <a
              href={tender.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-violet hover:underline"
            >
              Ouvrir l’annonce d’origine ↗
            </a>
          ) : null}
        </div>

        {tender.tags.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tender.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-violet-l px-2 py-0.5 text-xs font-medium text-violet"
              >
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {tender.description ? (
            <section className="bp-card rounded-xl p-5">
              <h2 className="font-display mb-2 text-sm font-bold">Description</h2>
              <p className="text-sm whitespace-pre-wrap text-gris">{tender.description}</p>
            </section>
          ) : null}

          <NotesEditor id={tender.id} notes={tender.notes ?? ''} />
        </div>

        <div className="space-y-4">
          <section className="bp-card rounded-xl p-5">
            <h2 className="font-display mb-3 text-sm font-bold">Informations</h2>
            <dl className="space-y-2 text-sm">
              {facts
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-gris-l">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>

          <section className="bp-card rounded-xl p-5">
            <h2 className="font-display mb-2 text-sm font-bold">Pourquoi ce score</h2>
            <ul className="space-y-1 text-xs text-gris">
              {tender.score_reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
