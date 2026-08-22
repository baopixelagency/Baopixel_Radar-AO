/** Une donnée constatée, avec l'endroit où elle l'a été. */
export type Evidence = {
  champ: 'phone' | 'email' | 'website' | 'address' | 'description' | 'name';
  valeur: string;
  source: string;
  url: string | null;
  constateLe: string; // ISO
};

export type ScrapedCompany = {
  name: string;
  sector: string | null;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  description: string | null;
  origin: 'osm' | 'site' | 'presse' | 'places' | 'manuel';
  originUrl: string | null;
  originRef: string | null;
  evidence: Evidence[];
};

export const COMPANY_STATUSES = [
  'a_qualifier',
  'a_contacter',
  'contacte',
  'rdv',
  'client',
  'sans_suite',
] as const;

export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  a_qualifier: 'À qualifier',
  a_contacter: 'À contacter',
  contacte: 'Contacté',
  rdv: 'Rendez-vous',
  client: 'Client',
  sans_suite: 'Sans suite',
};

export type Company = {
  id: string;
  name: string;
  sector: string | null;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  description: string | null;
  origin: string;
  origin_url: string | null;
  origin_ref: string | null;
  evidence: Evidence[];
  verified_at: string | null;
  status: CompanyStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
};
