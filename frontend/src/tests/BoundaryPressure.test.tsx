import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { BoundaryPressure } from '../components/BoundaryPressure';

describe('BoundaryPressure', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('activates top boundary pressure when wheeling up at scrollTop 0 and releases on reverse scroll', () => {
    const { container } = render(
      <div>
        <BoundaryPressure />
        <main style={{ height: '2000px' }}>Content</main>
      </div>,
    );

    const layer = container.querySelector('.boundary-pressure-layer') as HTMLElement;
    expect(layer).toHaveAttribute('data-pressure-edge', 'none');

    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      value: 2000,
      configurable: true,
    });

    fireEvent.wheel(window, { deltaY: -60, clientX: 640 });

    expect(layer).toHaveAttribute('data-pressure-edge', 'top');
    const topVal = parseFloat(layer.style.getPropertyValue('--bp-top'));
    expect(topVal).toBeGreaterThan(0.1);

    fireEvent.wheel(window, { deltaY: 20, clientX: 640 });
    expect(layer).toHaveAttribute('data-pressure-edge', 'none');
    expect(parseFloat(layer.style.getPropertyValue('--bp-top'))).toBe(0);
  });

  it('activates bottom boundary pressure when pushing past bottom of workspace scroll container', () => {
    const { container } = render(
      <div>
        <BoundaryPressure />
        <div className="workspace-canvas-column" data-testid="ws-scroll">
          Inner workspace
        </div>
      </div>,
    );

    const layer = container.querySelector('.boundary-pressure-layer') as HTMLElement;
    const ws = container.querySelector('.workspace-canvas-column') as HTMLElement;

    Object.defineProperty(ws, 'scrollTop', { value: 500, configurable: true });
    Object.defineProperty(ws, 'clientHeight', { value: 700, configurable: true });
    Object.defineProperty(ws, 'scrollHeight', { value: 1200, configurable: true });

    fireEvent.wheel(ws, { deltaY: 80, clientX: 400 });

    expect(layer).toHaveAttribute('data-pressure-edge', 'bottom');
    expect(parseFloat(layer.style.getPropertyValue('--bp-bottom'))).toBeGreaterThan(0.2);
  });

  it('ignores wheel events when an inner scrollable region still has room to scroll', () => {
    const { container } = render(
      <div>
        <BoundaryPressure />
        <div
          data-testid="inner-table"
          style={{ overflowY: 'auto' }}
        >
          Inner rows
        </div>
      </div>,
    );

    const layer = container.querySelector('.boundary-pressure-layer') as HTMLElement;
    const inner = container.querySelector('[data-testid="inner-table"]') as HTMLElement;

    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    Object.defineProperty(inner, 'scrollTop', { value: 45, configurable: true });
    Object.defineProperty(inner, 'clientHeight', { value: 200, configurable: true });
    Object.defineProperty(inner, 'scrollHeight', { value: 600, configurable: true });

    fireEvent.wheel(inner, { deltaY: -40, clientX: 300 });

    expect(layer).toHaveAttribute('data-pressure-edge', 'none');
  });
});
