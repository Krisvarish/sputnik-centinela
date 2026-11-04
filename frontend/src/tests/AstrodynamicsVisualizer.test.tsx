import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AstrodynamicsVisualizer } from '../components/AstrodynamicsVisualizer';

describe('AstrodynamicsVisualizer Component', () => {
  it('renders canvas with accessible role and initial observation scene description', () => {
    render(<AstrodynamicsVisualizer activeStep={1} />);
    const canvas = screen.getByRole('img', { name: /Scene 1: Satellite observation pass/i });
    expect(canvas).toBeInTheDocument();
    expect(canvas).toHaveAttribute('width', '360');
    expect(canvas).toHaveAttribute('height', '230');
  });

  it('updates accessible description when activeStep changes to propagation and analysis', () => {
    const { rerender } = render(<AstrodynamicsVisualizer activeStep={1} />);
    expect(screen.getByRole('img', { name: /Scene 1: Satellite observation pass/i })).toBeInTheDocument();

    rerender(<AstrodynamicsVisualizer activeStep={2} />);
    expect(screen.getByRole('img', { name: /Scene 2: True 3D orbital propagation/i })).toBeInTheDocument();

    rerender(<AstrodynamicsVisualizer activeStep={3} />);
    expect(screen.getByRole('img', { name: /Scene 3: Trajectory analysis/i })).toBeInTheDocument();
  });

  it('cycles scenes when clicking the canvas', () => {
    const onStepChange = vi.fn();
    render(<AstrodynamicsVisualizer activeStep={1} onStepChange={onStepChange} />);
    const canvas = screen.getByRole('img');
    fireEvent.click(canvas);
    expect(onStepChange).toHaveBeenCalledWith(2);
  });

  it('cycles scenes on keyboard Enter and Space', () => {
    const onStepChange = vi.fn();
    render(<AstrodynamicsVisualizer activeStep={2} onStepChange={onStepChange} />);
    const canvas = screen.getByRole('img');

    fireEvent.keyDown(canvas, { key: 'Enter' });
    expect(onStepChange).toHaveBeenCalledWith(3);

    fireEvent.keyDown(canvas, { key: ' ' });
    expect(onStepChange).toHaveBeenCalledWith(3);
  });

  it('wraps around to step 1 from step 3', () => {
    const onStepChange = vi.fn();
    render(<AstrodynamicsVisualizer activeStep={3} onStepChange={onStepChange} />);
    const canvas = screen.getByRole('img');
    fireEvent.click(canvas);
    expect(onStepChange).toHaveBeenCalledWith(1);
  });
});
