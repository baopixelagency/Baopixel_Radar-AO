'use client';

import { useState, useTransition } from 'react';
import { runProspection, runStartupWatch } from '@/app/actions';
import type { ProspectionReport } from '@/lib/prospection/ingest';

const SECTEURS = [
  { id: 'hotel', label: 'Hôtellerie & hébergement' },
  { id: 'restaurant', label: 'Restauration & bars' },
  { id: 'entreprise', label: 'Entreprises & bureaux' },
  { id: 'commerce', label: 'Commerce & boutiques' },
  { id: 'beaute', label: 'Beauté & bien-être' },
  { id: 'sante', label: 'Santé & cliniques' },
  { id: 'education', label: 'Écoles & formation' },
  { id: 'immobilier', label: 'Immobilier & finance' },
  { id: 'loisirs', label: 'Loisirs, culture & sport' },
  { id: 'associatif', label: 'ONG & associations' },
] as const;

const ZONES = [
  { id: 'dakar', label: 'Dakar et banlieue' },
  { id: 'petite-cote', label: 'Petite Côte — Saly, Mbour, Somone' },
  { id: 'thies', label: 'Thiès' },
  { id: 'saint-louis', label: 'Saint-Louis' },
  { id: 'casamance', label: 'Casamance' },
] as const;

export function RunProspection() {
  const [selected, setSelected] = useState<string[]>(['hotel']);
  const [zones, setZones] = useState<string[]>(['dakar']);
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

      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        {ZONES.map((zone) => {
          const active = zones.includes(zone.id);
          return (
            <button
              key={zone.id}
              type="button"
              onClick={() =>
                setZones((current) =>
                  active ? current.filter((id) => id !== zone.id) : [...current, zone.id],
                )
              }
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                active
                  ? 'border-orange bg-orange text-white'
                  : 'border-line bg-card text-gris hover:border-orange/40'
              }`}
            >
              {zone.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending || selected.length === 0 || zones.length === 0}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setReports(null);
              try {
                setReports(await runProspection(selected, zones));
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : String(cause));
              }
            })
          }
          className="rounded-lg bg-violet px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? 'Collecte en cours…' : 'Collecter'}
        </button>

        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              setReports(null);
              try {
                setReports([await runStartupWatch()]);
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : String(cause));
              }
            })
          }
          className="rounded-lg border border-violet px-4 py-1.5 text-sm font-semibold text-violet disabled:opacity-50"
        >
          Veille startups
        </button>
      </div>

      {pending ? (
        <p className="text-xs text-gris">
          OpenStreetMap est une ressource partagée : comptez jusqu’à une minute par secteur et par zone.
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
