import React, { useEffect, useState } from 'react';
import './ChapterProgressRail.css';

interface Chapter {
  id: string;
  num: string;
  label: string;
}

const CHAPTERS: Chapter[] = [
  { id: 'hero-chapter', num: '01', label: 'Archive' },
  { id: 'science-chapter', num: '02', label: 'Science' },
  { id: 'public-chapter', num: '03', label: 'Explore & Analyse' },
  { id: 'private-chapter', num: '04', label: 'My Satellites' },
  { id: 'operations-chapter', num: '05', label: 'Operations' },
];

export const ChapterProgressRail: React.FC = () => {
  const [activeChapter, setActiveChapter] = useState<string>('hero-chapter');
  const [scrollProgress, setScrollProgress] = useState<number>(0);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
      setScrollProgress(progress);

      // Determine active chapter by section bounds
      for (let i = CHAPTERS.length - 1; i >= 0; i--) {
        const el = document.getElementById(CHAPTERS[i].id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= window.innerHeight * 0.4) {
            setActiveChapter(CHAPTERS[i].id);
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToChapter = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: 'smooth',
      });
    }
  };

  return (
    <nav className="chapter-progress-rail" aria-label="Page chapter navigation">
      <div className="rail-track">
        <div
          className="rail-progress-bar"
          style={{ transform: `scaleY(${scrollProgress})` }}
          aria-hidden="true"
        />
      </div>

      <ul className="chapter-nodes-list">
        {CHAPTERS.map((ch) => {
          const isActive = activeChapter === ch.id;
          return (
            <li key={ch.id} className="chapter-node-item">
              <button
                className={`chapter-node-btn ${isActive ? 'active' : ''}`}
                onClick={() => scrollToChapter(ch.id)}
                aria-label={`Jump to chapter ${ch.num}: ${ch.label}`}
                aria-current={isActive ? 'step' : undefined}
              >
                <span className="node-indicator mono" aria-hidden="true">
                  {ch.num}
                </span>
                <span className="node-label mono">{ch.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
