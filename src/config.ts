import raw from '../config/supabase.public.json';

export interface PublicConfig {
  url: string;
  publishableKey: string;
}

export const config: PublicConfig = raw;

/** False while either value still starts with REPLACE_ (or is empty). */
export function isConfigured(c: PublicConfig = config): boolean {
  const ok = (v: string) => typeof v === 'string' && v.trim() !== '' && !v.startsWith('REPLACE_');
  return ok(c.url) && ok(c.publishableKey);
}
