'use client';

import { useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const inputClass = 'w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-noir';

  async function handleSubmit(formData: FormData) {
    setError(null);

    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
    });

    if (signInError) {
      setError(signInError.message);
      return;
    }

    // Le middleware relit la session depuis les cookies fraîchement posés.
    router.replace(params.get('suivant') || '/');
    router.refresh();
  }

  return (
    <form
      action={(formData) => startTransition(() => void handleSubmit(formData))}
      className="bp-card space-y-3 rounded-xl p-5"
    >
      <label className="block">
        <span className="mb-1 block text-xs text-gris-l">Email</span>
        <input name="email" type="email" required autoComplete="email" className={inputClass} />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs text-gris-l">Mot de passe</span>
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputClass}
        />
      </label>

      {error ? <p className="text-sm text-rouge">{error}</p> : null}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? 'Connexion…' : 'Se connecter'}
      </button>
    </form>
  );
}
