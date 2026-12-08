import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { setStore, Store } from '../lib/store';
import { dayRow, HABITS, RULES } from '../test/fixtures';
import { fakeApi } from '../test/fakeApi';
import { Today } from './Today';

const TODAY = '2026-12-08'; // a Tuesday
const YESTERDAY = '2026-12-07';

function setup(days: Record<string, ReturnType<typeof dayRow>> = {}) {
  localStorage.clear();
  const api = fakeApi();
  const store = new Store(api, localStorage);
  store.hydrate({ userId: 'u1', email: 'owner@example.test', habits: HABITS, rules: RULES, days, knownFrom: '2026-11-01' });
  setStore(store);
  return { api, store };
}

describe('Today', () => {
  beforeEach(() => localStorage.clear());

  it('renders the day from fixture data with the server’s score', () => {
    const row = dayRow(
      TODAY,
      { wake_time: '06:40', morning_sunlight: true, gym: true, muscle_focus: ['Knees'], weight_kg: 78.4 },
      ['Wake by 8:00', 'Morning sunlight', 'Trained', 'Knees'],
      3.5,
    );
    setup({ [TODAY]: row });
    render(<Today date={TODAY} today={TODAY} onDate={() => {}} />);

    expect(screen.getByRole('heading', { name: 'Tuesday' })).toBeInTheDocument();
    expect(screen.getByText('TODAY')).toHaveClass('rel-today');
    expect(screen.getByText('synced ✓')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Score 3.5 out of 10' })).toBeInTheDocument();
    // No "open:" line and no points on the chips any more.
    expect(screen.queryByText(/^open:/)).not.toBeInTheDocument();
    expect(screen.queryByText('½')).not.toBeInTheDocument();

    // Day type saved on the row: WFH, not marked automatic.
    expect(screen.getByRole('button', { name: 'WFH' })).toHaveAttribute('aria-pressed', 'true');

    // Saved values show; show_when reveals "Worked on" because Gym is ticked; Distance stays hidden.
    expect(screen.getByRole('button', { name: /Morning sunlight/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Stretching/ })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('group', { name: 'Worked on' })).toBeInTheDocument();
    expect(screen.queryByText(/Distance/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Weight (kg)')).toHaveValue('78.4');
    expect(screen.getByLabelText('Woke at: 06:40')).toBeInTheDocument();

    // Archived habits are hidden; there is no "More" group; each section is a card with a tally.
    expect(screen.queryByText('Old habit')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /More \(/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Music/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Morning' })).toBeInTheDocument();
    expect(screen.getByLabelText('3 of 6 filled')).toBeInTheDocument();
  });

  it('suggests but does not save until tapped, then saves the default day type first', async () => {
    const { api, store } = setup({ [YESTERDAY]: dayRow(YESTERDAY, { wake_time: '06:50', weight_kg: 78.4 }) });
    render(<Today date={TODAY} today={TODAY} onDate={() => {}} />);

    // Weight's last value is only a placeholder.
    expect(screen.getByLabelText('Weight (kg)')).toHaveValue('');
    expect(screen.getByLabelText('Weight (kg)')).toHaveAttribute('placeholder', '78.4');
    // Day type is automatic (WFH on a Tuesday) and not saved.
    expect(screen.getByRole('button', { name: 'WFH (automatic, not saved yet)' })).toHaveAttribute('aria-pressed', 'true');
    expect(store.state.sync.queue).toHaveLength(0);
    expect(api.sent).toHaveLength(0);

    // Tapping the suggested time and closing the picker saves it.
    const wake = screen.getByLabelText('Woke at: suggested 06:50, not saved');
    fireEvent.pointerDown(wake);
    fireEvent.blur(wake);
    expect(store.state.sync.queue.map((q) => [q.key, q.value])).toEqual([
      ['__day_type', 'WFH'],
      ['wake_time', '06:50'],
    ]);
    expect(screen.getByText('2 waiting')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'WFH' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('img', { name: /updating/ })).toBeInTheDocument();
  });

  it('marks an unlogged yesterday in red', () => {
    setup();
    render(<Today date={YESTERDAY} today={TODAY} onDate={() => {}} />);
    expect(screen.getByText('YESTERDAY')).toHaveClass('rel-open');
    expect(screen.getByRole('img', { name: 'Score 0 out of 10' })).toBeInTheDocument();
  });

  it('does not go past tomorrow', () => {
    setup();
    render(<Today date="2026-12-09" today={TODAY} onDate={() => {}} />);
    expect(screen.getByText('TOMORROW')).toHaveClass('rel-tomorrow');
    expect(screen.getByRole('button', { name: 'Next day' })).toBeDisabled();
  });

  it('toggles a check and a rating through the queue', async () => {
    const { store } = setup({ [TODAY]: dayRow(TODAY, { sleep_quality: 4 }) });
    render(<Today date={TODAY} today={TODAY} onDate={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: /Junk food/ }));
    expect(screen.getByRole('button', { name: /Junk food/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: /Sleep quality 4/ }));
    expect(store.view(TODAY).data.sleep_quality).toBeUndefined();
    act(() => store.syncer.clear());
  });
});
