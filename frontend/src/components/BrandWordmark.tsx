import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import './BrandWordmark.css';

interface BrandWordmarkProps {
  className?: string;
  tagline?: boolean;
  variant?: 'light' | 'dark';
}

export const BrandWordmark: React.FC<BrandWordmarkProps> = ({
  className = '',
  tagline = false,
  variant,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const variantClass = variant ? `wordmark-${variant}` : '';

  return (
    <Link
      to="/"
      className={`brand-wordmark-link ${variantClass} ${className}`}
      aria-label="Sputnik Centinela — Orbital Intelligence Platform Home"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
    >
      <div className="wordmark-container">
        <span className="wordmark-sputnik-wrapper" aria-hidden="true">
          <span className={`wordmark-latin ${isHovered ? 'fade-out' : 'fade-in'}`}>
            Sputnik
          </span>
          <span className={`wordmark-cyrillic ${isHovered ? 'fade-in' : 'fade-out'}`}>
            Спутник
          </span>
        </span>
        <span className="wordmark-centinela">Centinela</span>
      </div>
      {tagline && (
        <span className="wordmark-subtag mono" aria-hidden="true">
          ORBITAL SURVEILLANCE &amp; PREDICTION
        </span>
      )}
    </Link>
  );
};
