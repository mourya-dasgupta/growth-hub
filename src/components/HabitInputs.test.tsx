import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HABITS } from '../test/fixtures';
import { NumberTile, parseNumber, RatingRow, stepValue, StepperTile, TimeTile } from './HabitInputs';

const h = (key: string) => HABITS.find((x) => x.key === key)!;

describe('time tile', () => {
  it('shows the suggestion unsaved, with no extra buttons', () => {
    const onSave = vi.fn();
    render(<TimeTile habit={h('wake_time')} value={undefined} onSave={onSave} suggestion="06:50" />);
    expect(screen.getByText('06:50')).toBeInTheDocument();
    expect(screen.getByLabelText('Woke at: suggested 06:50, not saved')).toHaveValue('06:50');
    expect(screen.queryByRole('button')).not.toBeInTheDocument(); // no "change", no ✓, no ×
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves the suggestion when tapped and closed unchanged', () => {
    const onSave = vi.fn();
    render(<TimeTile habit={h('wake_time')} value={undefined} onSave={onSave} suggestion="06:50" />);
    const picker = screen.getByLabelText(/Woke at/);
    fireEvent.pointerDown(picker);
    fireEvent.focus(picker);
    fireEvent.blur(picker);
    expect(onSave).toHaveBeenCalledWith('06:50');
  });

  it('saves a new time, keeping the same native picker while it is chosen', () => {
    const onSave = vi.fn();
    render(<TimeTile habit={h('wake_time')} value={undefined} onSave={onSave} suggestion="06:50" />);
    const picker = screen.getByLabelText(/Woke at/);
    fireEvent.pointerDown(picker);
    fireEvent.change(picker, { target: { value: '07:15' } });
    expect(screen.getByLabelText(/Woke at/)).toBe(picker);
    expect(onSave).not.toHaveBeenCalled(); // not until the picker settles or closes
    fireEvent.blur(picker);
    expect(onSave).toHaveBeenCalledWith('07:15');
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('saves nothing when only tabbed past', () => {
    const onSave = vi.fn();
    render(<TimeTile habit={h('wake_time')} value={undefined} onSave={onSave} suggestion="06:50" />);
    const picker = screen.getByLabelText(/Woke at/);
    fireEvent.focus(picker);
    fireEvent.blur(picker);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('shows a saved time as filled, and does not re-save it on close', () => {
    const onSave = vi.fn();
    const { container } = render(<TimeTile habit={h('wake_time')} value="06:40" onSave={onSave} suggestion="06:50" />);
    expect(container.querySelector('.tile')).toHaveClass('filled');
    const picker = screen.getByLabelText('Woke at: 06:40');
    fireEvent.pointerDown(picker);
    fireEvent.blur(picker);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('number tile', () => {
  it('parses typed numbers', () => {
    expect(parseNumber('78.4')).toEqual({ ok: true, value: 78.4 });
    expect(parseNumber('78,4')).toEqual({ ok: true, value: 78.4 });
    expect(parseNumber(' ')).toEqual({ ok: true, value: null });
    expect(parseNumber('.5')).toEqual({ ok: true, value: 0.5 });
    expect(parseNumber('7a')).toEqual({ ok: false });
  });

  it('puts the unit in brackets, saves on Enter, and never saves the placeholder', async () => {
    const onSave = vi.fn();
    render(<NumberTile habit={h('weight_kg')} value={undefined} onSave={onSave} placeholder={78.4} />);
    const input = screen.getByLabelText('Weight (kg)');
    expect(input).toHaveAttribute('inputmode', 'decimal');
    expect(input).toHaveAttribute('placeholder', '78.4');
    fireEvent.blur(input);
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.type(input, '78.1{Enter}');
    expect(onSave).toHaveBeenCalledWith(78.1);
  });
});

describe('stepper tile', () => {
  const water = h('water_l');
  it('steps from empty, rounds to the step, clamps, and clears below the minimum', () => {
    expect(stepValue(null, water, 1)).toBe(0.25);
    expect(stepValue(null, water, -1)).toBeNull();
    expect(stepValue(0.25, water, 1)).toBe(0.5);
    expect(stepValue(0.1 + 0.2, water, 1)).toBe(0.55);
    expect(stepValue(10, water, 1)).toBe(10);
    expect(stepValue(0, water, -1)).toBeNull();
    expect(stepValue(0.25, water, -1)).toBe(0);
  });

  it('saves 400 ms after the last tap', () => {
    vi.useFakeTimers();
    const onSave = vi.fn();
    render(<StepperTile habit={water} value={undefined} onSave={onSave} />);
    expect(screen.getByText('Water (L)')).toBeInTheDocument();
    const plus = screen.getByRole('button', { name: 'More Water' });
    fireEvent.click(plus);
    fireEvent.click(plus);
    vi.advanceTimersByTime(399);
    expect(onSave).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(0.5);
    vi.useRealTimers();
  });
});

describe('rating row', () => {
  it('uses a five-face scale with a word for the choice, and clears on a second tap', async () => {
    const onSave = vi.fn();
    const { rerender } = render(<RatingRow habit={h('sleep_quality')} value={undefined} onSave={onSave} />);
    expect(screen.getByText('Tap to rate')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sleep quality 4: Good' }));
    expect(onSave).toHaveBeenCalledWith(4);
    rerender(<RatingRow habit={h('sleep_quality')} value={4} onSave={onSave} />);
    expect(screen.getByText('Good')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sleep quality 4: Good' }));
    expect(onSave).toHaveBeenLastCalledWith(null);
  });

  it('runs a bad rating (stress) from calm to stressed', () => {
    const stress = { ...h('sleep_quality'), key: 'stress', label: 'Stress', polarity: 'bad' as const };
    render(<RatingRow habit={stress} value={5} onSave={() => {}} />);
    expect(screen.getByRole('button', { name: 'Stress 5: Very high' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Stress 1: Very low' })).toHaveTextContent('😌');
  });
});
