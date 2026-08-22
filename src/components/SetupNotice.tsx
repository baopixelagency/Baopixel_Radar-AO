/**
 * Écran d'installation. Il remplace la page quand les tables n'existent pas
 * encore : c'est la première chose que voit quelqu'un qui déploie l'app, donc
 * il doit donner la marche à suivre plutôt qu'une trace d'erreur.
 */
export function SetupNotice({ migration = 'supabase_schema.sql' }: { migration?: string }) {
  return (
    <div className="bp-card mx-auto max-w-2xl rounded-xl p-7">
      <h1 className="font-display text-xl font-extrabold">Une étape avant de démarrer</h1>
      <p className="mt-2 text-sm text-gris">
        Les tables du Radar n’existent pas encore dans Supabase. Rien n’est cassé : le schéma
        n’a simplement pas encore été exécuté.
      </p>

      <ol className="mt-5 space-y-3 text-sm">
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet text-xs font-bold text-white">
            1
          </span>
          <span>
            Ouvrez votre projet Supabase, puis <strong>SQL Editor → New query</strong>.
          </span>
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet text-xs font-bold text-white">
            2
          </span>
          <span>
            Collez le contenu de{' '}
            <code className="rounded bg-violet-l px-1.5 py-0.5 text-xs text-violet">
              {migration}
            </code>{' '}
            (à la racine du projet) et lancez-le.
          </span>
        </li>
        <li className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet text-xs font-bold text-white">
            3
          </span>
          <span>Rechargez cette page.</span>
        </li>
      </ol>

      <p className="mt-5 text-xs text-gris-l">
        La liste restera vide tant qu’aucune collecte n’a tourné. Vous pouvez en lancer une
        depuis l’onglet Sources, ou ajouter un avis à la main.
      </p>
    </div>
  );
}
