import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HABITS } from '../test/fixtures';
import { NumberInput, parseNumber, stepValue, StepperInput, TimeInput } from './HabitInputs';

const h = (key: string) => HABITS.find((x) => x.key === key)!;

describe('time input', () => {
  it('keeps the same native picker while a time is being chosen', () => {
    const onSave = vi.fn();
    render(<TimeInput habit={h('wake_time')} value={undefined} onSave={onSave} suggestion="06:50" />);
    const picker = screen.getByLabelText('Woke at: choose a time');
    fireEvent.change(picker, { target: { value: '07:15' } });
    expect(screen.getByLabelText('Woke at: choose a time')).toBe(picker);
    expect(onSave).not.toHaveBeenCalled(); // not until the picker settles or closes
    fireEvent.blur(picker);
    expect(onSave).toHaveBeenCalledWith('07:15');
  });

  it('saves the suggestion only when tapped', async () => {
    const onSave = vi.fn();
    render(<TimeInput habit={h('wake_time')} value={undefined} onSave={onSave} suggestion="06:50" />);
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Save Woke at as 06:50' }));
    expect(onSave).toHaveBeenCalledWith('06:50');
  });

  it('clears a saved time', async () => {
    const onSave = vi.fn();
    render(<TimeInput habit={h('wake_time')} value="06:40" onSave={onSave} suggestion="06:50" />);
    expect(screen.queryByRole('button', { name: /Save Woke at/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear Woke at' }));
    expect(onSave).toHaveBeenCalledWith(null);
  });
});

describe('number input', () => {
  it('parses typed numbers', () => {
    expect(parseNumber('78.4')).toEqual({ ok: true, value: 78.4 });
    expect(parseNumber('78,4')).toEqual({ ok: true, value: 78.4 });
    expect(parseNumber(' ')).toEqual({ ok: true, value: null });
    expect(parseNumber('.5')).toEqual({ ok: true, value: 0.5 });
    expect(parseNumber('7a')).toEqual({ ok: false });
  });

  it('saves on Enter, and not a placeholder', async () => {
    const onSave = vi.fn();
    render(<NumberInput habit={h('weight_kg')} value={undefined} onSave={onSave} placeholder={78.4} />);
    const input = screen.getByLabelText('Weight');
    expect(input).toHaveAttribute('inputmode', 'decimal');
    fireEvent.blur(input);
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.type(input, '78.1{Enter}');
    expect(onSave).toHaveBeenCalledWith(78.1);
  });
});

describe('stepper', () => {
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

  it('saves 400 ms after the last tap', async () => {
    vi.useFakeTimers();
    const onSave = vi.fn();
    render(<StepperInput habit={water} value={undefined} onSave={onSave} />);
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
