import { CompanyStatusSelect } from './CompanyStatusSelect';
import type { Company } from '@/lib/prospection/types';

/**
 * Chaque coordonnée est affichée avec la source qui l'atteste. C'est le point
 * central du module : une fiche sans provenance ne vaut rien pour démarcher.
 */
export function CompanyCard({ company }: { company: Company }) {
  const contacts = [
    company.phone ? { label: 'Tél', value: company.phone, href: `tel:${company.phone}` } : null,
    company.email ? { label: 'Email', value: company.email, href: `mailto:${company.email}` } : null,
    company.website ? { label: 'Site', value: company.website, href: company.website } : null,
  ].filter((entry): entry is { label: string; value: string; href: string } => Boolean(entry));

  return (
    <article className="bp-card rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-bold">{company.name}</h3>
          <p className="mt-0.5 text-sm text-gris">
            {[company.sector, company.city, company.address].filter(Boolean).join(' · ')}
          </p>

          {company.description ? (
            <p className="mt-2 text-sm text-gris">{company.description}</p>
          ) : null}

          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {contacts.map((contact) => (
              <a
                key={contact.label}
                href={contact.href}
                target={contact.label === 'Site' ? '_blank' : undefined}
                rel="noopener noreferrer"
                className="font-medium text-violet hover:underline"
              >
                {contact.label} : {contact.value}
              </a>
            ))}
          </div>
        </div>

        <CompanyStatusSelect id={company.id} status={company.status} />
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-gris-l hover:text-violet">
          Provenance des {company.evidence.length} donnée(s)
        </summary>
        <ul className="mt-2 space-y-1 text-xs text-gris">
          {company.evidence.map((item) => (
            <li key={`${item.champ}-${item.valeur}`}>
              <span className="font-medium">{item.champ}</span> — {item.source}
              {item.url ? (
                <>
                  {' · '}
                  <a href={item.url} target="_blank" rel="noopener noreferrer" className="text-violet hover:underline">
                    voir la fiche source ↗
                  </a>
                </>
              ) : null}
              {' · constaté le '}
              {item.constateLe.slice(0, 10)}
            </li>
          ))}
        </ul>
      </details>
    </article>
  );
}
