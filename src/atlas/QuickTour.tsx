import { useEffect, useRef, useState } from 'react';
import { IconClose } from './icons';
import { TOUR, TOUR_IMAGES, type TourArt } from './tour';

const TOUCH = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

/** Simple drawings for the cards that have no 3D picture (currentColor + tokens only). */
function Art({ art }: { art: TourArt }) {
  const img = TOUR_IMAGES[art];
  if (art === 'gestures')
    return (
      <div className="atlas-tour-art is-gestures" aria-hidden>
        {(TOUCH
          ? [
              ['drag', 'Turn'],
              ['pinch', 'Zoom'],
              ['two', 'Move'],
            ]
          : [
              ['drag', 'Drag: turn'],
              ['scroll', 'Scroll: zoom'],
              ['two', 'Right-drag: move'],
            ]
        ).map(([kind, label]) => (
          <figure key={kind}>
            <svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              {kind === 'drag' && (
                <>
                  <circle cx="32" cy="36" r="7" fill="currentColor" stroke="none" opacity="0.85" />
                  <path d="M14 22c8-10 28-10 36 0" />
                  <path d="m46 14 4 8-9 1" />
                </>
              )}
              {kind === 'pinch' && (
                <>
                  <circle cx="22" cy="42" r="6" fill="currentColor" stroke="none" opacity="0.85" />
                  <circle cx="42" cy="22" r="6" fill="currentColor" stroke="none" opacity="0.85" />
                  <path d="m13 51 5-5M51 13l-5 5" />
                  <path d="M13 44v7h7M51 20v-7h-7" />
                </>
              )}
              {kind === 'scroll' && (
                <>
                  <rect x="20" y="10" width="24" height="40" rx="12" />
                  <path d="M32 18v8" />
                  <path d="m27 56 5 4 5-4" />
                </>
              )}
              {kind === 'two' && (
                <>
                  <circle cx="24" cy="38" r="6" fill="currentColor" stroke="none" opacity="0.85" />
                  <circle cx="40" cy="38" r="6" fill="currentColor" stroke="none" opacity="0.85" />
                  <path d="M12 18h40M46 12l6 6-6 6M18 12l-6 6 6 6" />
                </>
              )}
            </svg>
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </div>
    );
  if (art === 'search')
    return (
      <div className="atlas-tour-art is-search" aria-hidden>
        <div className="atlas-tour-searchbox">Search…</div>
        <div className="atlas-tour-chips">
          {['IAN', '36', '#30', 'mental foramen', 'numb', 'TMJ'].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>
    );
  return (
    <div className={`atlas-tour-art is-picture is-${art}`} aria-hidden>
      {img && <img src={img} alt="" width={1200} height={630} />}
      {art === 'details' && (
        <div className="atlas-tour-mini">
          <strong>Nerve supply</strong>
          <span>Tooth → Inferior alveolar</span>
          <span>Cheek-side gum → Buccal</span>
        </div>
      )}
    </div>
  );
}

/**
 * First-visit quick tour: five cards over a light scrim. The control a card talks about is raised above the
 * scrim with a soft ring (via data-tour on the atlas root). Re-open from About or the empty Details panel.
 */
export function QuickTour({ open, onClose, onAbout }: { open: boolean; onClose: () => void; onAbout: () => void }) {
  const [i, setI] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const step = TOUR[i];
  const last = i === TOUR.length - 1;

  useEffect(() => {
    if (open) setI(0);
  }, [open]);
  // point at the control this card talks about
  useEffect(() => {
    const root = document.querySelector('.atlas-root');
    if (!root) return;
    if (open && step.target) root.setAttribute('data-tour', step.target);
    else root.removeAttribute('data-tour');
    return () => root.removeAttribute('data-tour');
  }, [open, step.target]);
  useEffect(() => {
    if (!open) return;
    card.current?.focus({ preventScroll: true }); // the dialog itself takes focus (no ring on a button)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(TOUR.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const swipe = useRef<number | null>(null);
  if (!open) return null;
  return (
    <div className="atlas-tour" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={card}
        className="atlas-tour-card"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        onPointerDown={(e) => (swipe.current = e.clientX)}
        onPointerUp={(e) => {
          if (swipe.current === null) return;
          const dx = e.clientX - swipe.current;
          swipe.current = null;
          if (Math.abs(dx) > 60) setI((x) => Math.max(0, Math.min(TOUR.length - 1, x + (dx < 0 ? 1 : -1))));
        }}
      >
        <button className="atlas-icon-btn atlas-tour-close" onClick={onClose} aria-label="Close the tour">
          <IconClose />
        </button>
        <Art art={step.art} />
        <div className="atlas-tour-body" aria-live="polite">
          <p className="atlas-tour-count">
            {i + 1} of {TOUR.length}
          </p>
          <h2 id="tour-title">{step.title}</h2>
          <p>{TOUCH ? step.touch : step.mouse}</p>
          {i === 0 && (
            <button className="atlas-link-btn" onClick={onAbout}>
              About, sources & licences
            </button>
          )}
        </div>
        <div className="atlas-tour-dots" aria-hidden>
          {TOUR.map((_, k) => (
            <span key={k} className={k === i ? 'is-current' : ''} />
          ))}
        </div>
        <div className="atlas-tour-nav">
          {i === 0 ? (
            <button className="atlas-btn-tonal" onClick={onClose}>
              Skip
            </button>
          ) : (
            <button className="atlas-btn-tonal" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button className="atlas-btn-primary atlas-tour-next" onClick={() => (last ? onClose() : setI(i + 1))}>
            {last ? 'Start exploring' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
