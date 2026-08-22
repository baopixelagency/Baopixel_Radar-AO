'use client';

import { useState, useTransition } from 'react';
import { runCollection } from '@/app/actions';
import type { IngestReport } from '@/lib/ingest';

export function RunCollection() {
  const [reports, setReports] = useState<IngestReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            setReports(null);
            try {
              setReports(await runCollection());
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : String(cause));
            }
          })
        }
        className="rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? 'Collecte en cours…' : 'Lancer une collecte'}
      </button>

      {pending ? (
        <p className="mt-2 text-xs text-gris">
          Le portail DCMP répond en 20 à 60 s par requête : comptez une à deux minutes.
        </p>
      ) : null}

      {error ? <p className="mt-2 text-sm text-rouge">{error}</p> : null}

      {reports ? (
        <ul className="mt-3 space-y-1 text-sm">
          {reports.map((report) => (
            <li key={report.source} className={report.ok ? 'text-gris' : 'text-rouge'}>
              <span className="font-medium">{report.source}</span>
              {report.ok
                ? ` — ${report.found} trouvés, ${report.inserted} nouveaux`
                : ` — échec : ${report.error}`}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
