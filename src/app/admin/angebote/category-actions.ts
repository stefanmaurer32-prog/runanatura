'use server';

import { randomUUID } from 'node:crypto';
import { getRunaMember } from '../../../lib/runa-member';
import type { OfferCategory, OfferCategoryResult } from './offer-category';

function readText(form: FormData, field: string, limit: number) {
  const value = form.get(field);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length <= limit ? trimmed : null;
}

export async function saveOfferCategory(
  id: string | null, updatedAt: string | null, form: FormData
): Promise<OfferCategoryResult> {
  const member = await getRunaMember();
  if (member?.role !== 'admin' && member?.role !== 'superadmin') {
    return { error: 'Du benötigst Administrationsrechte, um Kategorien zu speichern.' };
  }

  const name = readText(form, 'name', 100);
  const description = readText(form, 'description', 2000);
  const icon = readText(form, 'icon', 16);
  const order = readText(form, 'sortOrder', 6);
  const active = form.get('active') === 'on';
  if (!name || description === null || icon === null || !order || !/^\d{1,5}$/.test(order)) {
    return { error: 'Gib eine Bezeichnung und eine Reihenfolge zwischen 0 und 99’999 ein.' };
  }

  const fields = { name, description: description || null, icon: icon || null, sort_order: Number(order), active };
  const categories = member.supabase.from('offer_categories');
  const slug = name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const write = id
    ? categories.update(fields).eq('id', id).eq('updated_at', updatedAt)
    : categories.insert({ ...fields, slug: slug || `kategorie-${randomUUID()}` });
  const { data, error } = await write
    .select('id,name,slug,description,icon,image_url,active,sort_order,updated_at').maybeSingle();

  if (error?.code === '23505') {
    return { error: 'Diese Bezeichnung ergibt eine bereits verwendete Kategorieadresse. Wähle eine andere Bezeichnung.' };
  }
  if (error) return { error: 'Die Kategorie konnte nicht gespeichert werden.' };
  if (!data) return { error: 'Die Kategorie wurde inzwischen geändert. Lade die Seite neu und prüfe die aktuelle Fassung.' };

  return { category: data as OfferCategory };
}
