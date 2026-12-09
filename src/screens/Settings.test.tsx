import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setStore, Store } from '../lib/store';
import { fakeApi } from '../test/fakeApi';
import { HABITS, RULES } from '../test/fixtures';
import { Settings } from './Settings';

function setup(rules = RULES) {
  localStorage.clear();
  const api = fakeApi();
  const store = new Store(api, localStorage);
  store.hydrate({ userId: 'u1', email: 'owner@example.test', habits: HABITS, rules, days: {}, knownFrom: null });
  setStore(store);
  render(<Settings today="2026-12-08" />);
  return { api };
}

describe('Settings', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('lists only the habits Today uses: no archived list, no Daily/More switch', () => {
    setup();
    const habits = screen.getByRole('region', { name: 'Habits' });
    expect(within(habits).getByRole('button', { name: 'Rename Woke at' })).toBeInTheDocument();
    expect(within(habits).queryByText('Old habit')).not.toBeInTheDocument();
    expect(within(habits).queryByText('Archived')).not.toBeInTheDocument();
    expect(within(habits).queryByRole('button', { name: /Unarchive/ })).not.toBeInTheDocument();
    expect(within(habits).queryByRole('button', { name: /Daily|More/ })).not.toBeInTheDocument();
  });

  it('asks before archiving, and archives only on yes', async () => {
    const { api } = setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await userEvent.click(screen.getByRole('button', { name: 'Archive Woke at' }));
    expect(confirm).toHaveBeenCalledWith('Archive “Woke at”? It disappears from Today; its data is kept.');
    expect(api.updateHabit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Archive Woke at' }));
    expect(api.updateHabit).toHaveBeenCalledWith(HABITS.find((h) => h.key === 'wake_time')!.id, { archived: true });
  });

  it('explains each scoring rule in current habit names, and lists what does not score', () => {
    setup();
    const scoring = screen.getByRole('region', { name: 'Scoring' });
    expect(within(scoring).getByText('Woke at 08:00 or earlier')).toBeInTheDocument();
    // The test fixtures have no Football habit, so its key shows instead.
    expect(within(scoring).getByText('Gym, Running or football ticked')).toBeInTheDocument();
    expect(within(scoring).getByText('“Knees” chosen in Worked on')).toBeInTheDocument();
    expect(within(scoring).getByText(/Don’t score:/).parentElement).toHaveTextContent('Slept at');
  });

  it('shows rules saved to start later, so a change can be checked before it begins', () => {
    const retired = RULES.map((r) => ({ ...r, effective_to: '2026-12-14' }));
    const next = [
      { ...RULES[0]!, id: 'n1', label: 'Asleep by 23:30', points: 0.5, kind: 'bedtime_lte' as const, habit_keys: ['sleep_time'], at_or_before: '23:30:00', effective_from: '2026-12-15' },
      { ...RULES[0]!, id: 'n2', label: 'Wake by 6:30', points: 0.5, habit_keys: ['wake_time'], at_or_before: '06:30:00', effective_from: '2026-12-15' },
    ];
    setup([...retired, ...next]);
    expect(screen.getByRole('heading', { name: 'From Tue 15 Dec' })).toBeInTheDocument();
    const now = screen.getByRole('list', { name: 'Scoring now' });
    expect(within(now).getByText('Wake by 8:00')).toBeInTheDocument();
    const later = screen.getByRole('list', { name: 'Scoring from 15 Dec' });
    expect(within(later).getByText('Slept at 23:30 or earlier (after midnight counts as late)')).toBeInTheDocument();
    expect(within(later).getByText('Woke at 06:30 or earlier')).toBeInTheDocument();
    expect(within(later).queryByText('Wake by 8:00')).not.toBeInTheDocument();
  });

  it('shows no "From" list when nothing is scheduled', () => {
    setup();
    expect(screen.queryByRole('heading', { name: /^From / })).not.toBeInTheDocument();
  });
});
