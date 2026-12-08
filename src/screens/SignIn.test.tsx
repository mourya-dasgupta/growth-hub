import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setStore, Store } from '../lib/store';
import { fakeApi } from '../test/fakeApi';
import { projectRef, SignIn } from './SignIn';

describe('Sign in', () => {
  beforeEach(() => localStorage.clear());

  it('explains a wrong email or password and names the project', async () => {
    const api = fakeApi({
      signIn: vi.fn(async () => ({
        ok: false as const,
        error: { code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 },
      })),
    });
    setStore(new Store(api, localStorage));
    render(<SignIn />);
    await userEvent.type(screen.getByLabelText('Email'), ' Owner@Example.test ');
    await userEvent.type(screen.getByLabelText('Password'), 'secret pass');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(api.signIn).toHaveBeenCalledWith('Owner@Example.test', 'secret pass'); // email trimmed, password untouched
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Wrong email or password. (Invalid login credentials · code invalid_credentials · HTTP 400)');
    expect(alert).toHaveTextContent(`project ${projectRef()}`);
    expect(alert).toHaveTextContent('Create new user');
  });

  it('shows any other server error in full, without the credentials hint', async () => {
    const api = fakeApi({ signIn: async () => ({ ok: false, error: { code: 'email_not_confirmed', message: 'Email not confirmed', status: 400 } }) });
    setStore(new Store(api, localStorage));
    render(<SignIn />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Email not confirmed · code email_not_confirmed · HTTP 400');
    expect(alert).not.toHaveTextContent('Create new user');
  });

  it('can show the password to check for typos', async () => {
    setStore(new Store(fakeApi(), localStorage));
    render(<SignIn />);
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByLabelText('Show password'));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
  });

  it('reads the project id from the URL', () => {
    expect(projectRef('https://abcdefgh.supabase.co')).toBe('abcdefgh');
  });
});
