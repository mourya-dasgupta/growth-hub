import { describe, expect, it } from 'vitest';
import { slugify, uniqueKey } from './slug';

describe('slugs', () => {
  it('makes database-valid keys', () => {
    expect(slugify('Cold shower')).toBe('cold_shower');
    expect(slugify('  Post-meal walk!  ')).toBe('post_meal_walk');
    expect(slugify('Work & learning')).toBe('work_and_learning');
    expect(slugify('Café visits')).toBe('cafe_visits');
    expect(slugify('10k steps')).toBe('h_10k_steps');
    expect(slugify('🔥🔥')).toBe('habit');
    const long = slugify('a'.repeat(80));
    expect(long).toHaveLength(40);
    for (const s of ['Cold shower', '10k steps', 'a'.repeat(80), '—']) expect(slugify(s)).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });

  it('adds _2, _3 when taken', () => {
    expect(uniqueKey('Cold shower', [])).toBe('cold_shower');
    expect(uniqueKey('Cold shower', ['cold_shower'])).toBe('cold_shower_2');
    expect(uniqueKey('Cold shower', ['cold_shower', 'cold_shower_2'])).toBe('cold_shower_3');
    const k = uniqueKey('b'.repeat(60), ['b'.repeat(40)]);
    expect(k).toBe(`${'b'.repeat(38)}_2`);
    expect(k).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });
});
