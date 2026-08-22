'use client';

import { useTransition } from 'react';
import { updateCompanyStatus } from '@/app/actions';
import { COMPANY_STATUSES, COMPANY_STATUS_LABELS, type CompanyStatus } from '@/lib/prospection/types';

export function CompanyStatusSelect({ id, status }: { id: string; status: CompanyStatus }) {
  const [pending, startTransition] = useTransition();

  return (
    <select
      value={status}
      disabled={pending}
      aria-label="Statut de prospection"
      onChange={(event) => {
        const next = event.target.value as CompanyStatus;
        startTransition(() => void updateCompanyStatus(id, next));
      }}
      className="rounded-lg border border-line bg-card px-2 py-1 text-xs font-medium text-noir disabled:opacity-50"
    >
      {COMPANY_STATUSES.map((value) => (
        <option key={value} value={value}>
          {COMPANY_STATUS_LABELS[value]}
        </option>
      ))}
    </select>
  );
}
