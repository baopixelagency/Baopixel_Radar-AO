'use client';

import { useState, useTransition } from 'react';
import { analysePasted, createManualTender } from '@/app/actions';

const FIELDS = [
  { name: 'title', label: 'Titre', required: true },
  { name: 'organization', label: 'Organisme / client' },
  { name: 'deadline', label: 'Date limite', type: 'date' },
  { name: 'url', label: 'Lien vers l’annonce', type: 'url' },
  { name: 'contact', label: 'Contact' },
  { name: 'budgetText', label: 'Budget annoncé' },
] as const;

type Values = Partial<Record<(typeof FIELDS)[number]['name'] | 'description', string>>;

export function AddForm() {
  const [raw, setRaw] = useState('');
  const [values, setValues] = useState<Values>({});
  const [analysed, setAnalysed] = useState(false);
  const [pending, startTransition] = useTransition();

  const inputClass =
    'w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-noir';

  return (
    <div className="space-y-4">
      <section className="bp-card rounded-xl p-5">
        <h2 className="font-display mb-2 text-sm font-bold">1. Coller l’annonce</h2>
        <textarea
          value={raw}
          rows={7}
          placeholder="Collez ici le post LinkedIn, le mail ou les TDR…"
          onChange={(event) => setRaw(event.target.value)}
          className={inputClass}
        />
        <button
          type="button"
          disabled={pending || !raw.trim()}
          onClick={() =>
            startTransition(async () => {
              const parsed = await analysePasted(raw);
              setValues({
                title: parsed.title,
                organization: parsed.organization ?? '',
                deadline: parsed.deadline ?? '',
                url: parsed.url ?? '',
                contact: parsed.contact ?? '',
                budgetText: parsed.budgetText ?? '',
                description: parsed.description,
              });
              setAnalysed(true);
            })
          }
          className="mt-2 rounded-lg bg-violet px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? 'Analyse…' : 'Analyser le texte'}
        </button>
        {analysed ? (
          <p className="mt-2 text-xs text-gris">
            Champs pré-remplis ci-dessous. Vérifiez-les : l’extraction est automatique.
          </p>
        ) : null}
      </section>

      <form action={createManualTender} className="bp-card space-y-3 rounded-xl p-5">
        <h2 className="font-display text-sm font-bold">2. Vérifier et enregistrer</h2>

        {FIELDS.map((field) => (
          <label key={field.name} className="block">
            <span className="mb-1 block text-xs text-gris-l">
              {field.label}
              {'required' in field && field.required ? ' *' : ''}
            </span>
            <input
              name={field.name}
              type={'type' in field ? field.type : 'text'}
              required={'required' in field && field.required}
              value={values[field.name] ?? ''}
              onChange={(event) =>
                setValues((current) => ({ ...current, [field.name]: event.target.value }))
              }
              className={inputClass}
            />
          </label>
        ))}

        <label className="block">
          <span className="mb-1 block text-xs text-gris-l">Description</span>
          <textarea
            name="description"
            rows={6}
            value={values.description ?? ''}
            onChange={(event) =>
              setValues((current) => ({ ...current, description: event.target.value }))
            }
            className={inputClass}
          />
        </label>

        <input type="hidden" name="sourceLabel" value="Ajout manuel" />

        <button
          type="submit"
          className="rounded-lg bg-orange px-4 py-2 text-sm font-semibold text-white"
        >
          Enregistrer dans le pipeline
        </button>
      </form>
    </div>
  );
}
