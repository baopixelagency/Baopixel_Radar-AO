'use client';

import { useState, useTransition } from 'react';
import { runProspection } from '@/app/actions';
import type { ProspectionReport } from '@/lib/prospection/ingest';

const SECTEURS = [
  { id: 'hotel', label: 'Hôtellerie' },
  { id: 'restaurant', label: 'Restauration' },
  { id: 'entreprise', label: 'Entreprises & bureaux' },
  { id: 'commerce', label: 'Commerce' },
  { id: 'sante', label: 'Santé' },
] as const;

export function RunProspection() {
  const [selected, setSelected] = useState<string[]>(['hotel']);
  const [city, setCity] = useState('Dakar');
  const [reports, setReports] = useState<ProspectionReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {SECTEURS.map((secteur) => {
          const active = selected.includes(secteur.id);
          return (
            <button
              key={secteur.id}
              type="button"
              onClick={() =>
                setSelected((current) =>
                  active ? current.filter((id) => id !== secteur.id) : [...current, secteur.id],
                )
              }
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                active
                  ? 'border-violet bg-violet text-white'
                  : 'border-line bg-card text-gris hover:border-violet/40'
              }`}
            >
              {secteur.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={city}
          onChange={(event) => setCity(event.target.value)}
          placeholder="Ville"
          className="rounded-lg border border-line bg-card px-3 py-1.5 text-sm text-noir"
        />
        <button
          type="button"
          disabled={pending || selected.length === 0}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setReports(null);
              try {
                setReports(await runProspection(selected, city));
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : String(cause));
              }
            })
          }
          className="rounded-lg bg-violet px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? 'Collecte en cours…' : 'Collecter'}
        </button>
      </div>

      {pending ? (
        <p className="text-xs text-gris">
          OpenStreetMap est une ressource partagée : comptez jusqu’à une minute par secteur.
        </p>
      ) : null}

      {error ? <p className="text-sm text-rouge">{error}</p> : null}

      {reports ? (
        <ul className="space-y-1 text-sm">
          {reports.map((report) => (
            <li key={report.secteur} className={report.ok ? 'text-gris' : 'text-rouge'}>
              <span className="font-medium">{report.secteur}</span>
              {report.ok
                ? ` — ${report.found} trouvées, ${report.withContact} joignables, ${report.inserted} nouvelles`
                : ` — échec : ${report.error}`}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
