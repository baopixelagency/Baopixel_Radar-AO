'use client';

import { useTransition } from 'react';
import { updateStatus } from '@/app/actions';
import { STATUSES, STATUS_LABELS, type Status } from '@/lib/types';

export function StatusSelect({ id, status }: { id: string; status: Status }) {
  const [pending, startTransition] = useTransition();

  return (
    <select
      value={status}
      disabled={pending}
      aria-label="Statut de l'avis"
      onChange={(event) => {
        const next = event.target.value as Status;
        startTransition(() => {
          void updateStatus(id, next);
        });
      }}
      className="rounded-lg border border-line bg-card px-2 py-1 text-xs font-medium text-noir disabled:opacity-50"
    >
      {STATUSES.map((value) => (
        <option key={value} value={value}>
          {STATUS_LABELS[value]}
        </option>
      ))}
    </select>
  );
}
