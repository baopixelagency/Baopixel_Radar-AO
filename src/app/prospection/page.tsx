import { CompanyCard } from '@/components/CompanyCard';
import { RunProspection } from '@/components/RunProspection';
import { fetchCompanies, SchemaMissingError } from '@/lib/queries';
import { SetupNotice } from '@/components/SetupNotice';

export const dynamic = 'force-dynamic';

export default async function ProspectionPage() {
  let companies;
  try {
    companies = await fetchCompanies();
  } catch (error) {
    if (error instanceof SchemaMissingError) return <SetupNotice migration="supabase_migration_02.sql" />;
    throw error;
  }

  const joignables = companies.filter((company) => company.phone || company.email);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Prospection</h1>
        <p className="mt-1 text-sm text-gris">
          {companies.length} entreprises, dont {joignables.length} directement joignables.
          Chaque coordonnée affiche sa source : rien n’est deviné.
        </p>
      </div>

      <section className="bp-card rounded-xl p-5">
        <h2 className="font-display mb-1 text-sm font-bold">Collecter des entreprises</h2>
        <p className="mb-3 text-sm text-gris">
          Les données viennent d’OpenStreetMap, dont la licence autorise la réutilisation.
          Seules les fiches portant au moins un moyen de contact sont enregistrées.
        </p>
        <RunProspection />
      </section>

      {companies.length === 0 ? (
        <div className="bp-card rounded-xl p-8 text-center">
          <p className="font-medium">Aucune entreprise pour l’instant.</p>
          <p className="mt-1 text-sm text-gris">Lancez une collecte ci-dessus pour démarrer.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {companies.map((company) => (
            <CompanyCard key={company.id} company={company} />
          ))}
        </div>
      )}
    </div>
  );
}
