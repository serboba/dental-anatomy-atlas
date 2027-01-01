// Underlined words in the texts, and the box that explains them: hover (mouse) or tap (phone). What they point at lights
// up in the 3D view (Spotlight.tsx).
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { instrumentPicture } from '../surgery/instruments';
import { storageGet, storageSet } from './About';
import { markTerms, type Mark, type Term, type TermContext } from './glossary';
import { IconClose } from './icons';
import { cameraPose } from './share';
import { closeSpot, openSpot, spot, spotChanged, useSpot } from './spotlight';
import { useAtlas } from './store';

const HINT_KEY = 'odont-words-seen-v1';

/** Marks the words of several texts that are read together: each word once. */
const Marked = createContext<Map<string, Mark[]>>(new Map());
export function TermScope({ texts, context, children }: { texts: string[]; context: TermContext; children: React.ReactNode }) {
  const key = texts.join('\n');
  const marks = useMemo(() => {
    const used = new Set<string>();
    return new Map(texts.map((t) => [t, markTerms(t, context, used)]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, context]);
  return <Marked.Provider value={marks}>{children}</Marked.Provider>;
}

/** A text of the surrounding TermScope, its known words underlined. */
export function Terms({ text }: { text: string }) {
  const marks = useContext(Marked).get(text);
  if (!marks) return <>{text}</>;
  return <>{marks.map((m, i) => (m.term ? <Word key={i} term={m.term} text={m.text} /> : m.text))}</>;
}

const later = { t: 0 };
const soon = (f: () => void, ms: number) => {
  window.clearTimeout(later.t);
  later.t = window.setTimeout(f, ms);
};

function Word({ term, text }: { term: Term; text: string }) {
  const s = useSpot();
  const ref = useRef<HTMLSpanElement>(null);
  const open = s.el !== null && s.el === ref.current;
  // the word leaves the page (another step): its box goes with it
  useEffect(() => {
    const el = ref.current;
    return () => {
      if (spot.el === el) closeSpot();
    };
  }, []);
  const toggle = () => {
    window.clearTimeout(later.t);
    storageSet(HINT_KEY);
    if (open && spot.pinned) closeSpot();
    else if (ref.current) openSpot(term, ref.current, true);
  };
  return (
    // a span, not a button: a term of several words must be able to break over the line
    <span
      ref={ref}
      role="button"
      tabIndex={0}
      className="atlas-term"
      aria-expanded={open}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        toggle();
      }}
      onPointerEnter={(e) => {
        if (e.pointerType !== 'mouse' || (spot.pinned && spot.term)) return;
        const el = e.currentTarget;
        soon(() => {
          storageSet(HINT_KEY);
          openSpot(term, el, false);
        }, 120);
      }}
      onPointerLeave={(e) => e.pointerType === 'mouse' && !spot.pinned && soon(closeSpot, 220)}
    >
      {text}
    </span>
  );
}

/** One line, until the first word has been opened. It goes with the next step, not at once: the text would move away from
 *  under the pointer, and the box would close again. */
export function TermHint() {
  const [seen] = useState(() => !!storageGet(HINT_KEY));
  if (seen) return null;
  return <p className="atlas-term-hint">{window.matchMedia('(hover: hover)').matches ? 'Point at an underlined word' : 'Tap an underlined word'} to see what it means and where it is.</p>;
}

/** The box with the explanation: beside the card on a desktop, over the card on a phone (the 3D picture stays free). */
export function TermBox() {
  const s = useSpot();
  const { dispatch, state } = useAtlas();
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const turned = useRef(false);
  const { term, el } = s;

  useLayoutEffect(() => {
    if (!term || !el || !box.current) return setAt(null);
    if (window.innerWidth <= 1100) {
      // placed by the stylesheet, over the card: the tapped word moves out from under it
      const under = el.getBoundingClientRect().bottom + 12 - box.current.getBoundingClientRect().top;
      let card = el.parentElement;
      while (card && !/auto|scroll/.test(getComputedStyle(card).overflowY)) card = card.parentElement;
      if (under > 0 && spot.pinned) card?.scrollBy({ top: under });
      return setAt(null);
    }
    const b = box.current.getBoundingClientRect(), w = el.getBoundingClientRect();
    const card = (el.closest('.atlas-guide, .atlas-panel-left, .atlas-panel-right') ?? el).getBoundingClientRect();
    const left = card.right + 12 + b.width < window.innerWidth ? card.right + 12 : card.left - 12 - b.width;
    setAt({ left, top: Math.max(76, Math.min(window.innerHeight - b.height - 16, w.top - 16)) });
  }, [term, el, s.seen, s.outside]);

  // the step gets its view back
  useEffect(() => {
    if (term || !turned.current) return;
    turned.current = false;
    if (state.guide) dispatch({ type: 'guideFocus' });
  }, [term, state.guide, dispatch]);

  useEffect(() => {
    if (!term) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // (the guide itself stays open)
      e.stopImmediatePropagation();
      closeSpot();
    };
    const down = (e: PointerEvent) => {
      const t = e.target as Element;
      // (turning the 3D view to look at the lit part does not close it)
      if (!box.current?.contains(t) && !t.closest?.('.atlas-term, canvas')) closeSpot();
    };
    const scroll = (e: Event) => !spot.pinned && !box.current?.contains(e.target as Node) && closeSpot();
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('scroll', scroll, true);
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [term]);

  if (!term) return null;
  const pic = term.pic ? instrumentPicture(term.pic) : undefined;
  const turn = () => {
    const pose = cameraPose.get?.(), to = s.outside;
    if (!pose || !to) return;
    const d = to.map((x, i) => x - pose.t[i]);
    turned.current = true;
    spot.pinned = true;
    spot.outside = null;
    spotChanged();
    dispatch({ type: 'pose', p: pose.p.map((x, i) => x + d[i]) as [number, number, number], t: to });
  };
  return (
    <div
      ref={box}
      className="atlas-term-box"
      role="dialog"
      aria-label={term.name}
      data-where={term.show ? (s.seen ?? 'wait') : 'none'}
      style={at ?? undefined}
      onPointerEnter={() => window.clearTimeout(later.t)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && !spot.pinned && soon(closeSpot, 220)}
    >
      <div className="atlas-term-head">
        <h3>{term.name}</h3>
        <button className="atlas-icon-btn" onClick={closeSpot} aria-label="Close explanation">
          <IconClose />
        </button>
      </div>
      <div className="atlas-term-body">
        {pic && <img src={`/shots/instruments/${pic.picture}.png`} alt="" width={84} height={84} />}
        <div aria-live="polite">
          <p>{term.what || pic?.use}</p>
          {term.look && (
            <p>
              <b>How it looks: </b>
              {term.look}
            </p>
          )}
        </div>
      </div>
      {s.seen === 'lit' && (
        <p className="atlas-term-where">
          <span className="atlas-dot is-spot" />
          {term.show?.dir ? 'The arrow shows this direction.' : 'Lit up in the 3D view.'}
        </p>
      )}
      {s.seen === 'lit' && s.outside && (
        <button className="atlas-btn-tonal" onClick={turn}>
          Turn the view to it
        </button>
      )}
      {s.seen === 'away' && !pic && <p className="atlas-term-where">Not visible in this step.</p>}
      {term.missing && <p className="atlas-term-where">Not part of this 3D model.</p>}
    </div>
  );
}
