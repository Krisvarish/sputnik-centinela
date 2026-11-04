import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { BrandWordmark } from '../components/BrandWordmark';

describe('BrandWordmark Component', () => {
  it('renders with accessible aria-label and homepage link', () => {
    render(
      <BrowserRouter>
        <BrandWordmark />
      </BrowserRouter>
    );

    const link = screen.getByRole('link', {
      name: /Sputnik Centinela — Orbital Intelligence Platform Home/i,
    });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/');
  });

  it('contains both Sputnik Latin and Cyrillic text in DOM without layout shift', () => {
    render(
      <BrowserRouter>
        <BrandWordmark />
      </BrowserRouter>
    );

    expect(screen.getByText('Sputnik')).toBeInTheDocument();
    expect(screen.getByText('Спутник')).toBeInTheDocument();
    expect(screen.getByText('Centinela')).toBeInTheDocument();
  });

  it('toggles Cyrillic active state on hover and focus', () => {
    render(
      <BrowserRouter>
        <BrandWordmark />
      </BrowserRouter>
    );

    const link = screen.getByRole('link');
    const cyrillic = screen.getByText('Спутник');

    // Default: Cyrillic is fade-out
    expect(cyrillic).toHaveClass('fade-out');

    // Hover: Cyrillic becomes fade-in
    fireEvent.mouseEnter(link);
    expect(cyrillic).toHaveClass('fade-in');

    // Leave: Cyrillic becomes fade-out
    fireEvent.mouseLeave(link);
    expect(cyrillic).toHaveClass('fade-out');

    // Keyboard focus: Cyrillic becomes fade-in
    fireEvent.focus(link);
    expect(cyrillic).toHaveClass('fade-in');

    // Blur: Cyrillic returns to fade-out
    fireEvent.blur(link);
    expect(cyrillic).toHaveClass('fade-out');
  });
});
