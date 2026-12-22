import { supabase } from '@repo/api-client/supabase/client';

export interface ListingTemplate {
  id: string;
  name: string;
  description: string;
  html: string;
  is_default: boolean;
  /** False when the customer's plan does not include it. */
  allowed: boolean;
}

const STORAGE_KEY = 'selected_listing_template_id';

/** Every open template, the default one first. */
export async function fetchListingTemplates(): Promise<ListingTemplate[]> {
  const { data, error } = await (supabase.rpc as any)('my_listing_templates');
  if (error) throw error;
  return data ?? [];
}

/** The template in use: the chosen one while it is open, otherwise the default. */
export function activeTemplate(templates: ListingTemplate[], chosen: string | null): ListingTemplate | undefined {
  return templates.find((t) => t.id === chosen && t.allowed) ?? templates.find((t) => t.is_default);
}

async function readSettings(userId: string): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.from('profiles').select('settings').eq('id', userId).single();
  if (error) throw error;
  return (data.settings as Record<string, unknown> | null) ?? {};
}

export async function fetchChosenTemplateId(userId: string): Promise<string | null> {
  const id = (await readSettings(userId))[STORAGE_KEY];
  return typeof id === 'string' ? id : null;
}

/** Saves the choice, then hands it to the extension. */
export async function chooseListingTemplate(userId: string, templateId: string): Promise<void> {
  const settings = { ...(await readSettings(userId)), [STORAGE_KEY]: templateId };
  const { error } = await supabase.from('profiles').update({ settings: settings as any }).eq('id', userId);
  if (error) throw error;
  localStorage.setItem(STORAGE_KEY, templateId);
  window.postMessage({ type: 'SYNC_LISTING_TEMPLATE', templateId }, window.location.origin);
}
