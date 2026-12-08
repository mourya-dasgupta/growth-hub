// Habit keys are permanent (CLAUDE.md rule 4). A new habit's key is a slug of its
// label, made unique with _2, _3 ... The database requires ^[a-z][a-z0-9_]{0,39}$.

const MAX = 40;

export function slugify(label: string): string {
  let s = label
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) s = 'habit';
  if (!/^[a-z]/.test(s)) s = `h_${s}`;
  return s.slice(0, MAX).replace(/_+$/g, '');
}

export function uniqueKey(label: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = slugify(label);
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = `_${n}`;
    const candidate = `${base.slice(0, MAX - suffix.length).replace(/_+$/g, '')}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}
