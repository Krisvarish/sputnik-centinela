import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { scrollPageToTop } from '../utils/scroll';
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
  const [isGlitching, setIsGlitching] = useState(false);
  const glitchTimeoutRef = useRef<number | null>(null);
  const { pathname } = useLocation();
  const variantClass = variant ? `wordmark-${variant}` : '';

  const isHomeRoute = ['/', '/overview', '/observatory', '/discovery'].includes(pathname);

  const handleClick = () => {
    if (isHomeRoute) {
      scrollPageToTop('smooth');
    }
  };

  const triggerDatamosh = () => {
    setIsGlitching(true);
    if (glitchTimeoutRef.current) {
      window.clearTimeout(glitchTimeoutRef.current);
    }
    glitchTimeoutRef.current = window.setTimeout(() => {
      setIsGlitching(false);
    }, 420);
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
    triggerDatamosh();
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    triggerDatamosh();
  };

  const handleFocus = () => {
    setIsHovered(true);
    triggerDatamosh();
  };

  const handleBlur = () => {
    setIsHovered(false);
  };

  useEffect(() => {
    return () => {
      if (glitchTimeoutRef.current) {
        window.clearTimeout(glitchTimeoutRef.current);
      }
    };
  }, []);

  return (
    <Link
      to="/"
      className={`brand-wordmark-link ${variantClass} ${className}`}
      aria-label="Sputnik Centinela — Orbital Intelligence Platform Home"
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      <div className={`wordmark-container ${isGlitching ? 'is-datamoshing' : ''}`}>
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
