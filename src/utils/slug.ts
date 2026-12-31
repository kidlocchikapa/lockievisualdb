export function slugify(input: string): string {
  return String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 120);
}

export function ensureSlug(value: string | null | undefined, fallback: string): string {
  const s = slugify(value || '');
  if (s) return s;
  const fb = slugify(fallback || '');
  if (fb) return fb;
  return 'item';
}
