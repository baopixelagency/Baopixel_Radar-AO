import { AddForm } from '@/components/AddForm';

export default function AjouterPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold">Ajouter un appel d’offres</h1>
        <p className="mt-1 text-sm text-gris">
          Les meilleures opportunités arrivent souvent hors portail : un post LinkedIn, un mail,
          une info d’un partenaire. Collez l’annonce brute, le formulaire se pré-remplit.
        </p>
      </div>

      <AddForm />
    </div>
  );
}
