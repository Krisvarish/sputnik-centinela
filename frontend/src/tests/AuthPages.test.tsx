import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SignInPage } from '../pages/SignInPage';
import { SignUpPage } from '../pages/SignUpPage';

const mockSignIn = vi.fn();
const mockSignUp = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    signIn: mockSignIn,
    signUp: mockSignUp,
    signOut: vi.fn(),
  }),
}));

vi.mock('../context/FleetContext', () => ({
  useFleet: () => ({ watchlistIds: new Set<string>(), count: 0 }),
}));

describe('AuthPages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders SignInPage paper overview, password toggle, and submits credentials', async () => {
    mockSignIn.mockResolvedValue({ error: null });

    render(
      <MemoryRouter initialEntries={['/signin']}>
        <SignInPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Your Orbital Workspace.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign In to Centinela' })).toBeInTheDocument();
    expect(screen.getByText('Synced Fleet Watchlists & Private Craft')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Register Account' })).toHaveAttribute('href', '/signup');

    const emailInput = screen.getByLabelText('EMAIL ADDRESS');
    const passwordInput = screen.getByLabelText('PASSWORD') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput.type).toBe('text');

    fireEvent.change(emailInput, { target: { value: ' operator@centinela.org ' } });
    fireEvent.change(passwordInput, { target: { value: 'supersecret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In to Mission Workspace' }));

    await waitFor(() => {
      expect(mockSignIn).toHaveBeenCalledWith('operator@centinela.org', 'supersecret123');
    });
  });

  it('shows error banner when SignInPage sign-in fails', async () => {
    mockSignIn.mockResolvedValue({ error: new Error('Invalid login credentials') });

    render(
      <MemoryRouter initialEntries={['/signin']}>
        <SignInPage />
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('EMAIL ADDRESS'), { target: { value: 'bad@centinela.org' } });
    fireEvent.change(screen.getByLabelText('PASSWORD'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In to Mission Workspace' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid login credentials');
  });

  it('validates password length and mismatch on SignUpPage and submits valid registration', async () => {
    mockSignUp.mockResolvedValue({ error: null });

    render(
      <MemoryRouter initialEntries={['/signup']}>
        <SignUpPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Register Workspace Account' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('EMAIL ADDRESS'), { target: { value: 'new@centinela.org' } });
    fireEvent.change(screen.getByLabelText('PASSWORD'), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText('CONFIRM PASSWORD'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Workspace Account' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Password must be at least 8 characters');
    expect(mockSignUp).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('PASSWORD'), { target: { value: 'validpass123' } });
    fireEvent.change(screen.getByLabelText('CONFIRM PASSWORD'), { target: { value: 'different123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Workspace Account' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match');
    expect(mockSignUp).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('CONFIRM PASSWORD'), { target: { value: 'validpass123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Workspace Account' }));

    await waitFor(() => {
      expect(mockSignUp).toHaveBeenCalledWith('new@centinela.org', 'validpass123');
    });

    expect(await screen.findByRole('status')).toHaveTextContent('Registration Submitted');
  });
});
