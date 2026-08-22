import { fetchLastRuns, countByStatus, SchemaMissingError } from '@/lib/queries';
import { SetupNotice } from '@/components/SetupNotice';
import { SOURCES } from '@/lib/sources';
import { STATUS_LABELS, type Status } from '@/lib/types';
import { signOut } from '@/app/actions';
import { RunCollection } from '@/components/RunCollection';

export const dynamic = 'force-dynamic';

export default async function SourcesPage() {
  let runs, counts;
  try {
    [runs, counts] = await Promise.all([fetchLastRuns(), countByStatus()]);
  } catch (error) {
    if (error instanceof SchemaMissingError) return <SetupNotice />;
    throw error;
  }
  const runBySource = new Map(runs.map((run) => [run.source, run]));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Sources</h1>
        <p className="mt-1 text-sm text-gris">
          Collecte automatique chaque matin à 6 h. Une source en échec n’empêche pas les autres.
        </p>
      </div>

      <section className="bp-card rounded-xl p-5">
        <h2 className="font-display mb-1 text-sm font-bold">Collecte manuelle</h2>
        <p className="mb-3 text-sm text-gris">
          À utiliser pour le premier remplissage, ou pour rattraper une collecte manquée.
        </p>
        <RunCollection />
      </section>

      <section className="bp-card overflow-hidden rounded-xl">
        <table className="w-full text-sm">
          <thead className="bg-violet-ll text-left text-xs text-gris">
            <tr>
              <th className="px-4 py-2 font-semibold">Source</th>
              <th className="px-4 py-2 font-semibold">Dernière collecte</th>
              <th className="px-4 py-2 font-semibold">Avis</th>
              <th className="px-4 py-2 font-semibold">État</th>
            </tr>
          </thead>
          <tbody>
            {SOURCES.map((source) => {
              const run = runBySource.get(source.id);

              return (
                <tr key={source.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <a
                      href={source.homepage}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium hover:text-violet"
                    >
                      {source.label} ↗
                    </a>
                  </td>
                  <td className="px-4 py-2 text-gris">
                    {run ? new Date(run.ran_at).toLocaleString('fr-FR') : 'Jamais'}
                  </td>
                  <td className="px-4 py-2 text-gris">
                    {run ? `${run.items_found} trouvés · ${run.items_new} nouveaux` : '—'}
                  </td>
                  <td className="px-4 py-2">
                    {!run ? (
                      <span className="text-gris-l">En attente</span>
                    ) : run.ok ? (
                      <span className="text-vert">OK</span>
                    ) : (
                      <span className="text-rouge" title={run.error ?? ''}>
                        Échec
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="bp-card rounded-xl p-5">
        <h2 className="font-display mb-3 text-sm font-bold">Répartition du portefeuille</h2>
        <div className="flex flex-wrap gap-4 text-sm">
          {Object.entries(counts).map(([status, count]) => (
            <div key={status}>
              <span className="font-display text-xl font-extrabold text-violet">{count}</span>
              <span className="ml-1.5 text-gris">
                {STATUS_LABELS[status as Status] ?? status}
              </span>
            </div>
          ))}
        </div>
      </section>

      <form action={signOut}>
        <button type="submit" className="text-sm text-gris hover:text-rouge">
          Se déconnecter
        </button>
      </form>
    </div>
  );
}
