import React from 'react';
import './Badge.css';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'regime-leo' | 'regime-meo' | 'regime-geo' | 'ok' | 'unsupported' | 'warning' | 'danger' | 'neutral' | 'navy' | 'outline';
  size?: 'sm' | 'md';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'sm',
  className = '',
}) => {
  return (
    <span className={`badge badge-${variant} badge-${size} ${className} mono`}>
      {children}
    </span>
  );
};
