import React, { useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import './ScrollProgressIndicator.css';

gsap.registerPlugin(ScrollTrigger);

const CHAPTERS = [
  { id: 'hero-chapter', label: 'Earth Orbital Archive' },
  { id: 'science-chapter', label: 'Science in Practice' },
  { id: 'public-chapter', label: 'Explore & Analyse' },
  { id: 'private-chapter', label: 'My Satellites' },
  { id: 'operations-chapter', label: 'Mission Operations' },
];

interface ScrollProgressIndicatorProps {
  onNavigateChapter?: (id: string) => void;
}

/**
 * ScrollProgressIndicator — Understated horizontal page-progress line directly
 * beneath the sticky navigation header with accessible chapter jump segments.
 */
export const ScrollProgressIndicator: React.FC<ScrollProgressIndicatorProps> = ({
  onNavigateChapter,
}) => {
  const containerRef = useRef<HTMLElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const fill = fillRef.current;
      if (!fill) return;

      gsap.set(fill, { scaleX: 0, transformOrigin: 'left center' });

      const st = ScrollTrigger.create({
        start: 'top top',
        end: 'max',
        onUpdate: (self) => {
          gsap.set(fill, { scaleX: self.progress });
        },
      });

      return () => {
        st.kill();
      };
    },
    { scope: containerRef }
  );

  const handleSegmentClick = (id: string) => {
    if (onNavigateChapter) {
      onNavigateChapter(id);
    } else {
      const el = document.getElementById(id);
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 76;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    }
  };

  return (
    <nav
      ref={containerRef}
      className="scroll-progress-indicator"
      aria-label="Page chapter progress"
    >
      <div ref={fillRef} className="scroll-progress-indicator-fill" aria-hidden="true" />
      <div className="scroll-progress-segments">
        {CHAPTERS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            className="scroll-progress-segment-btn"
            onClick={() => handleSegmentClick(ch.id)}
            aria-label={`Jump to ${ch.label}`}
            title={ch.label}
          >
            <span className="sr-only">
              {ch.label}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
};
