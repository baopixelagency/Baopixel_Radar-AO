import Link from 'next/link';
import { ScoreBadge } from './ScoreBadge';
import { DeadlinePill } from './DeadlinePill';
import { StatusSelect } from './StatusSelect';
import { formatFrDate, daysUntil } from '@/lib/dates';
import type { Tender } from '@/lib/types';

export function TenderCard({ tender }: { tender: Tender }) {
  // Sans date limite, la date de publication est le seul indice de fraîcheur :
  // un avis publié il y a des mois est presque sûrement clos.
  const publishedDaysAgo = tender.published_at ? -(daysUntil(tender.published_at) ?? 0) : null;
  const looksStale = !tender.deadline && publishedDaysAgo !== null && publishedDaysAgo > 60;

  return (
    <article className="bp-card rounded-xl p-4 transition hover:border-violet/40">
      <div className="flex items-start gap-3">
        <ScoreBadge score={tender.score} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/avis/${tender.id}`}
            className="font-display text-base leading-snug font-bold text-noir hover:text-violet"
          >
            {tender.title}
          </Link>

          <p className="mt-1 truncate text-sm text-gris">
            {tender.organization ?? <span className="text-gris-l">Organisme non précisé</span>}
            {tender.reference ? ` · ${tender.reference}` : ''}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="text-gris-l">
              Publié le{' '}
              <span className="font-medium text-gris">
                {tender.published_at ? formatFrDate(tender.published_at) : 'date inconnue'}
              </span>
            </span>

            <span className="text-gris-l">
              Dépôt{' '}
              <span className="font-medium text-gris">
                {tender.deadline ? formatFrDate(tender.deadline) : 'non précisé'}
              </span>
            </span>

            <DeadlinePill deadline={tender.deadline} />

            {looksStale ? (
              <span className="rounded-md bg-orange-l px-1.5 py-0.5 font-medium text-orange">
                Sans date limite, publié il y a {publishedDaysAgo} j
              </span>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="rounded-md bg-violet-l px-1.5 py-0.5 text-[11px] font-medium text-violet">
              {tender.source_label}
            </span>
            {tender.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="text-[11px] text-gris-l">
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <StatusSelect id={tender.id} status={tender.status} />
          {tender.url ? (
            <a
              href={tender.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium text-violet hover:underline"
            >
              Source ↗
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}
