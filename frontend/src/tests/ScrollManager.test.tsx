import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';
import { ScrollManager } from '../components/ScrollManager';
import { BrandWordmark } from '../components/BrandWordmark';
import { registerLenis, unregisterLenis } from '../utils/scroll';

describe('ScrollManager & BrandWordmark scroll restoration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn();
  });

  it('resets scroll to top (0, 0) when navigating to homepage via BrandWordmark', () => {
    render(
      <MemoryRouter initialEntries={['/catalog']}>
        <ScrollManager />
        <BrandWordmark />
        <Routes>
          <Route path="/" element={<div>Home Hero</div>} />
          <Route path="/catalog" element={<div>Catalog</div>} />
        </Routes>
      </MemoryRouter>
    );

    vi.mocked(window.scrollTo).mockClear();

    fireEvent.click(
      screen.getByRole('link', {
        name: /Sputnik Centinela — Orbital Intelligence Platform Home/i,
      })
    );

    expect(screen.getByText('Home Hero')).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('smoothly scrolls to top via Lenis when clicking BrandWordmark while already on homepage', () => {
    const fakeLenis = { scrollTo: vi.fn() } as any;
    registerLenis(fakeLenis);

    render(
      <MemoryRouter initialEntries={['/']}>
        <ScrollManager />
        <BrandWordmark />
        <Routes>
          <Route path="/" element={<div>Home Hero</div>} />
        </Routes>
      </MemoryRouter>
    );

    fakeLenis.scrollTo.mockClear();

    fireEvent.click(
      screen.getByRole('link', {
        name: /Sputnik Centinela — Orbital Intelligence Platform Home/i,
      })
    );

    expect(fakeLenis.scrollTo).toHaveBeenCalledWith(0, {
      immediate: false,
      force: true,
    });

    unregisterLenis(fakeLenis);
  });

  it('does not reset scroll when only search query params change on the same route', () => {
    render(
      <MemoryRouter initialEntries={['/catalog']}>
        <ScrollManager />
        <Link to="/catalog?q=starlink">Filter Starlink</Link>
        <Routes>
          <Route path="/catalog" element={<div>Catalog</div>} />
        </Routes>
      </MemoryRouter>
    );

    vi.mocked(window.scrollTo).mockClear();

    fireEvent.click(screen.getByRole('link', { name: /Filter Starlink/i }));

    expect(window.scrollTo).not.toHaveBeenCalled();
  });
});
