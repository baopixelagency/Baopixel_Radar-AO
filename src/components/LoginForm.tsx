'use client';

import { useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@supabase/ssr';

type Mode = 'signin' | 'reset_request' | 'reset_verify';

const COPY: Record<Mode, { sub: string; submit: string }> = {
  signin: {
    sub: 'Connectez-vous avec le compte utilisé pour Studio Facturation.',
    submit: 'Se connecter',
  },
  reset_request: {
    sub: 'Saisissez votre email : vous recevrez un code à six chiffres.',
    submit: 'Recevoir le code',
  },
  reset_verify: {
    sub: 'Saisissez le code reçu, puis choisissez un nouveau mot de passe.',
    submit: 'Définir le mot de passe',
  },
};

/** Un mot de passe court est la première cause de compte compromis. */
function passwordProblem(password: string): string | null {
  if (password.length < 10) return 'Le mot de passe doit faire au moins 10 caractères.';
  if (!/[a-z]/.test(password)) return 'Ajoutez au moins une minuscule.';
  if (!/[A-Z]/.test(password)) return 'Ajoutez au moins une majuscule.';
  if (!/[0-9]/.test(password)) return 'Ajoutez au moins un chiffre.';
  return null;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const inputClass = 'w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-noir';

  function goTo(next: Mode) {
    setMode(next);
    setError(null);
    setNotice(null);
    setPassword('');
  }

  function client() {
    return createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );
  }

  async function submit() {
    setError(null);
    setNotice(null);
    const supabase = client();

    if (mode === 'reset_request') {
      if (!email) return setError('Saisissez votre email.');
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email);
      // Ne jamais révéler si l'adresse existe : ce serait un moyen d'énumérer
      // les comptes. Seule une limite de débit est remontée telle quelle.
      if (resetError && /rate|limit/i.test(resetError.message)) {
        return setError(resetError.message);
      }
      goTo('reset_verify');
      setNotice("Si un compte existe pour cette adresse, un code vient d'être envoyé.");
      return;
    }

    if (mode === 'reset_verify') {
      if (code.length !== 6) return setError('Le code fait six chiffres.');
      const problem = passwordProblem(password);
      if (problem) return setError(problem);

      const { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: 'recovery',
      });
      if (verifyError) return setError('Code invalide ou expiré. Redemandez un code.');

      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) return setError(updateError.message);

      router.replace(params.get('suivant') || '/');
      router.refresh();
      return;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) return setError(signInError.message);

    // Le middleware relit la session depuis les cookies fraîchement posés.
    router.replace(params.get('suivant') || '/');
    router.refresh();
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gris">{COPY[mode].sub}</p>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          startTransition(() => void submit());
        }}
        className="bp-card space-y-3 rounded-xl p-5"
      >
        {mode !== 'reset_verify' ? (
          <label className="block">
            <span className="mb-1 block text-xs text-gris-l">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={inputClass}
            />
          </label>
        ) : null}

        {mode === 'reset_verify' ? (
          <label className="block">
            <span className="mb-1 block text-xs text-gris-l">Code reçu par mail</span>
            <input
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="000000"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
              className={`${inputClass} text-center text-lg font-bold tracking-[0.4em]`}
            />
          </label>
        ) : null}

        {mode !== 'reset_request' ? (
          <label className="block">
            <span className="mb-1 block text-xs text-gris-l">
              {mode === 'reset_verify' ? 'Nouveau mot de passe' : 'Mot de passe'}
            </span>
            <input
              type="password"
              required
              autoComplete={mode === 'reset_verify' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={inputClass}
            />
          </label>
        ) : null}

        {error ? <p className="text-sm text-rouge">{error}</p> : null}
        {notice ? <p className="text-sm text-vert">{notice}</p> : null}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-violet px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {pending ? 'Un instant…' : COPY[mode].submit}
        </button>

        <div className="text-center text-xs">
          {mode === 'signin' ? (
            <button
              type="button"
              onClick={() => goTo('reset_request')}
              className="text-gris underline hover:text-violet"
            >
              Mot de passe oublié ?
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goTo('signin')}
              className="text-gris underline hover:text-violet"
            >
              ← Revenir à la connexion
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
