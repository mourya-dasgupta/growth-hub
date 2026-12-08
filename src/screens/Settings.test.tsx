import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setStore, Store } from '../lib/store';
import { fakeApi } from '../test/fakeApi';
import { HABITS, RULES } from '../test/fixtures';
import { Settings } from './Settings';

function setup() {
  localStorage.clear();
  const api = fakeApi();
  const store = new Store(api, localStorage);
  store.hydrate({ userId: 'u1', email: 'owner@example.test', habits: HABITS, rules: RULES, days: {}, knownFrom: null });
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
});
