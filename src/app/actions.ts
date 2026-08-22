'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { ingestAllSources } from '@/lib/ingest';
import { parseAnnouncement } from '@/lib/parse-pasted';
import { scoreTender } from '@/lib/scoring';
import { titleKeyOf } from '@/lib/ingest';
import { STATUSES, type Status } from '@/lib/types';
import { ingestCompanies, ingestStartupNews } from '@/lib/prospection/ingest';
import type { SecteurId, ZoneId } from '@/lib/prospection/osm';
import { COMPANY_STATUSES, type CompanyStatus } from '@/lib/prospection/types';

export async function updateStatus(id: string, status: Status) {
  if (!STATUSES.includes(status)) throw new Error(`Statut inconnu : ${status}`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from('ao_tenders').update({ status }).eq('id', id);
  if (error) throw new Error(`Mise à jour impossible : ${error.message}`);

  revalidatePath('/');
  revalidatePath('/pipeline');
  revalidatePath(`/avis/${id}`);
}

export async function updateNotes(id: string, notes: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from('ao_tenders').update({ notes }).eq('id', id);
  if (error) throw new Error(`Enregistrement des notes impossible : ${error.message}`);

  revalidatePath(`/avis/${id}`);
}

/** Pré-remplit le formulaire à partir d'un post LinkedIn ou d'un mail collé. */
export async function analysePasted(raw: string) {
  return parseAnnouncement(raw);
}

export async function createManualTender(formData: FormData) {
  const value = (key: string) => (formData.get(key)?.toString().trim() || null);

  const title = value('title');
  if (!title) throw new Error('Le titre est obligatoire.');

  const tender = {
    source: 'manuel',
    sourceLabel: value('sourceLabel') ?? 'Ajout manuel',
    title,
    organization: value('organization'),
    deadline: value('deadline'),
    url: value('url'),
    contact: value('contact'),
    budgetText: value('budgetText'),
    description: value('description'),
  };

  const { score, reasons, tags } = scoreTender(tender);
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from('ao_tenders')
    .insert({
      fingerprint: `manuel:${titleKeyOf(title)}:${Date.now()}`,
      title_key: titleKeyOf(title),
      source: tender.source,
      source_label: tender.sourceLabel,
      title: tender.title,
      organization: tender.organization,
      url: tender.url,
      contact: tender.contact,
      budget_text: tender.budgetText,
      description: tender.description,
      deadline: tender.deadline,
      score,
      score_reasons: reasons,
      tags,
      // Un avis saisi à la main l'a été volontairement : il entre directement
      // dans le pipeline plutôt que dans la file « nouveau ».
      status: 'a_etudier',
      is_manual: true,
    })
    .select('id')
    .single();

  if (error) throw new Error(`Enregistrement impossible : ${error.message}`);

  revalidatePath('/');
  revalidatePath('/pipeline');
  redirect(`/avis/${data.id}`);
}

/**
 * Collecte déclenchée à la main depuis l'onglet Sources. Elle écrit sous la
 * session de l'utilisateur : la clé de service n'est nécessaire que pour le
 * cron, qui tourne sans personne de connecté.
 */
export async function runCollection() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Connexion requise pour lancer une collecte.');

  const reports = await ingestAllSources({ client: supabase });

  // Ne pas revalider /sources : cette page porte le rapport de collecte dans
  // l'état du composant, qu'un nouveau rendu effacerait aussitôt.
  revalidatePath('/');
  revalidatePath('/pipeline');
  return reports;
}

export async function updateCompanyStatus(id: string, status: CompanyStatus) {
  if (!COMPANY_STATUSES.includes(status)) throw new Error(`Statut inconnu : ${status}`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from('ao_companies').update({ status }).eq('id', id);
  if (error) throw new Error(`Mise à jour impossible : ${error.message}`);

  revalidatePath('/prospection');
}

/** Collecte d'entreprises lancée depuis l'interface, sous la session en cours. */
export async function runProspection(secteurs: string[], zones: string[]) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Connexion requise pour lancer une collecte.');

  const reports = await ingestCompanies(supabase, secteurs as SecteurId[], zones as ZoneId[]);
  revalidatePath('/prospection');
  return reports;
}

/** Veille presse lancée à la main ; elle tourne aussi chaque jour via le cron. */
export async function runStartupWatch() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Connexion requise.');

  const report = await ingestStartupNews(supabase);
  revalidatePath('/prospection');
  return report;
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
