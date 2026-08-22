'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { STATUSES, STATUS_LABELS } from '@/lib/types';

const SOURCES = [
  { value: 'toutes', label: 'Toutes les sources' },
  { value: 'dcmp', label: 'Marchés publics (DCMP)' },
  { value: 'pfongue', label: 'PFONGUE' },
  { value: 'senoffre', label: 'SenOffre' },
  { value: 'marchesdusenegal', label: 'Marchés du Sénégal' },
  { value: 'manuel', label: 'Ajouts manuels' },
];

const SCORES = [
  { value: '0', label: 'Tout ce qui a été trouvé' },
  { value: '20', label: 'Filtré (≥ 20)' },
  { value: '35', label: 'Seulement les pertinents (≥ 35)' },
];

export function Filters() {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    startTransition(() => router.push(`/?${next.toString()}`));
  };

  const selectClass =
    'rounded-lg border border-line bg-card px-3 py-1.5 text-sm text-noir disabled:opacity-50';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="search"
        defaultValue={params.get('q') ?? ''}
        placeholder="Rechercher un mot-clé…"
        disabled={pending}
        onKeyDown={(event) => {
          if (event.key === 'Enter') update('q', event.currentTarget.value.trim());
        }}
        className={`${selectClass} min-w-52 flex-1`}
      />

      <select
        value={params.get('source') ?? 'toutes'}
        disabled={pending}
        onChange={(event) => update('source', event.target.value)}
        className={selectClass}
      >
        {SOURCES.map((source) => (
          <option key={source.value} value={source.value}>
            {source.label}
          </option>
        ))}
      </select>

      <select
        value={params.get('statut') ?? 'tous'}
        disabled={pending}
        onChange={(event) => update('statut', event.target.value)}
        className={selectClass}
      >
        <option value="tous">Tous les statuts</option>
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABELS[status]}
          </option>
        ))}
      </select>

      <select
        value={params.get('score') ?? '0'}
        disabled={pending}
        onChange={(event) => update('score', event.target.value)}
        className={selectClass}
      >
        {SCORES.map((score) => (
          <option key={score.value} value={score.value}>
            {score.label}
          </option>
        ))}
      </select>

      <label className="flex items-center gap-2 text-sm text-gris">
        <input
          type="checkbox"
          checked={params.get('echus') === '1'}
          disabled={pending}
          onChange={(event) => update('echus', event.target.checked ? '1' : '')}
          className="accent-violet"
        />
        Inclure les échus
      </label>
    </div>
  );
}
