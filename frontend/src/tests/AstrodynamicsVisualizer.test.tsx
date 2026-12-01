import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AstrodynamicsVisualizer } from '../components/AstrodynamicsVisualizer';

describe('AstrodynamicsVisualizer Component', () => {
  it('renders canvas with accessible role and initial observation scene description', () => {
    render(<AstrodynamicsVisualizer activeStep={1} />);
    const canvas = screen.getByRole('img', { name: /Scene 1: Satellite observation pass/i });
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveAttribute('width', '360');
    expect(canvas).toHaveAttribute('height', '230');
    expect(canvas).not.toHaveAttribute('title');
  });

  it('updates accessible description when activeStep changes to propagation and analysis', () => {
    const { rerender } = render(<AstrodynamicsVisualizer activeStep={1} />);
    expect(screen.getByRole('img', { name: /Scene 1: Satellite observation pass/i })).toBeInTheDocument();

    rerender(<AstrodynamicsVisualizer activeStep={2} />);
    expect(screen.getByRole('img', { name: /Scene 2: True 3D orbital propagation/i })).toBeInTheDocument();

    rerender(<AstrodynamicsVisualizer activeStep={3} />);
    expect(screen.getByRole('img', { name: /Scene 3: Trajectory analysis/i })).toBeInTheDocument();
  });
});
