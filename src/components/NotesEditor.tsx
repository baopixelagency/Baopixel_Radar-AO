'use client';

import { useState, useTransition } from 'react';
import { updateNotes } from '@/app/actions';

export function NotesEditor({ id, notes }: { id: string; notes: string }) {
  const [value, setValue] = useState(notes);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <section className="bp-card rounded-xl p-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="font-display text-sm font-bold">Notes</h2>
        {saved && !pending ? <span className="text-xs text-vert">Enregistré</span> : null}
      </div>

      <textarea
        value={value}
        rows={6}
        placeholder="Qui pilote, quelles pièces manquent, avec quel partenaire on y va…"
        onChange={(event) => {
          setValue(event.target.value);
          setSaved(false);
        }}
        className="w-full rounded-lg border border-line bg-card p-3 text-sm text-noir"
      />

      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await updateNotes(id, value);
            setSaved(true);
          })
        }
        className="mt-2 rounded-lg bg-violet px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? 'Enregistrement…' : 'Enregistrer'}
      </button>
    </section>
  );
}
