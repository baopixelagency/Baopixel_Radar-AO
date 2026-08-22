import Link from 'next/link';
import { ScoreBadge } from './ScoreBadge';
import { DeadlinePill } from './DeadlinePill';
import { StatusSelect } from './StatusSelect';
import type { Tender } from '@/lib/types';

export function TenderCard({ tender }: { tender: Tender }) {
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
            {tender.organization ?? tender.source_label}
            {tender.reference ? ` · ${tender.reference}` : ''}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <DeadlinePill deadline={tender.deadline} />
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
