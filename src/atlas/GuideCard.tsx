import { useEffect, useMemo, useRef } from 'react';
import type { TermContext } from './glossary';
import { IconClose } from './icons';
import { JawControls } from './jaw';
import { Injections, Instruments, StepPlayer } from './StepPlayer';
import { useSurgeryKit } from './SurgeryLayer';
import { TermHint, TermScope, Terms } from './Terms';
import { isListed, useAtlas } from './store';

/** List of visual guides (a dialog). */
export function GuidesMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { guides, dispatch } = useAtlas();
  const ref = useRef<HTMLDialogElement>(null);
  const procedures = guides.filter((g) => g.surgery && isListed(g));
  const pick = (id: string) => {
    dispatch({ type: 'guide', id, step: 0 });
    onClose();
  };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="atlas-guides-menu" aria-labelledby="guides-title" onClose={onClose} onCancel={onClose}>
      <div className="atlas-guides-menu-head">
        <h2 id="guides-title">Visual guides</h2>
        <button className="atlas-icon-btn" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
      </div>
      <p className="atlas-guides-menu-lede">Short picture stories. Colours link each nerve or muscle to what it does.</p>
      <GuideList items={guides.filter((g) => !g.surgery)} onPick={pick} />
      {procedures.length > 0 && (
        <>
          <h3 className="atlas-guides-menu-sub">Procedures</h3>
          <p className="atlas-guides-menu-lede">Step by step on the 3D model: each movement checked for collisions, each step shown from where it can be seen.</p>
          <GuideList items={procedures} onPick={pick} />
        </>
      )}
      <p className="atlas-guides-menu-note">Written for Odont and under review by a dental student. Paths marked schematic are drawn, not scanned.</p>
    </dialog>
  );
}

function GuideList({ items, onPick }: { items: ReturnType<typeof useAtlas>['guides']; onPick: (id: string) => void }) {
  return (
    <ul>
      {items.map((g) => (
        <li key={g.id}>
          <button className="atlas-guide-item" onClick={() => onPick(g.id)}>
            <img src={`/shots/guides/${g.id}-1.jpg`} alt="" width={120} height={63} loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
            <span>
              <strong>{g.title}</strong>
              <small>
                {g.steps.length} steps
                {g.surgery?.status === 'draft' && <em className="atlas-draft-tag">Draft · not yet reviewed</em>}
              </small>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The step card shown while a guide is running. */
export function GuideCard() {
  const { state, dispatch, activeGuide } = useAtlas();
  const swipe = useRef<number | null>(null);
  const g = activeGuide ?? undefined;
  const stepIndex = g && state.guide ? Math.min(state.guide.step, g.steps.length - 1) : 0;
  const go = (i: number) => g && dispatch({ type: 'guide', id: g.id, step: Math.max(0, Math.min(g.steps.length - 1, i)) });

  const kit = useSurgeryKit(g?.surgery?.kit)?.kit;
  // the teeth this guide speaks of by number
  const context = useMemo<TermContext>(() => ({ guide: g?.id ?? '', teeth: new Set(g?.surgery?.teeth ?? []) }), [g]);
  const depths = useMemo(() => (kit?.needles ?? (kit?.needle ? [kit.needle] : [])).map((n) => Math.round(10 * Math.hypot(...n.tip.map((x, i) => x - n.entry[i])))), [kit]);

  useEffect(() => {
    if (!g) return;
    const onKey = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return;
      if (e.defaultPrevented || document.querySelector('dialog[open], .atlas-tour')) return; // About / guide list / tour handle their own keys
      if (e.key === 'ArrowRight') go(stepIndex + 1);
      if (e.key === 'ArrowLeft') go(stepIndex - 1);
      if (e.key === 'Escape') dispatch({ type: 'guide', id: null });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!g) return null;
  const step = g.steps[stepIndex];
  const last = stepIndex === g.steps.length - 1;
  return (
    <section
      className="atlas-guide"
      aria-label={`Guide: ${g.title}`}
      aria-live="polite"
      onPointerDown={(e) => (swipe.current = e.clientX)}
      onPointerUp={(e) => {
        if (swipe.current === null) return;
        const dx = e.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(dx) > 60) go(stepIndex + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="atlas-guide-top">
        <span className="atlas-guide-name">
          {g.title}
          {g.surgery && g.surgery.status !== 'reviewed' && <em className="atlas-draft-tag">Draft · not yet reviewed, not clinical guidance</em>}
        </span>
        <button className="atlas-icon-btn" onClick={() => dispatch({ type: 'guide', id: null })} aria-label="Close guide">
          <IconClose />
        </button>
      </div>
      <div className="atlas-guide-dots" aria-label={`Step ${stepIndex + 1} of ${g.steps.length}`}>
        {g.steps.map((_, i) => (
          <button key={i} aria-current={i === stepIndex} aria-label={`Step ${i + 1}`} onClick={() => go(i)}>
            <span />
          </button>
        ))}
      </div>
      <h2 className="atlas-guide-title">
        <span className="atlas-guide-num">{stepIndex + 1}</span>
        {step.title}
      </h2>
      <TermScope texts={[step.caption]} context={context}>
        <p className="atlas-guide-caption">
          <Terms text={step.caption} />
        </p>
      </TermScope>
      <TermHint key={`${g.id}/${stepIndex}`} />
      {step.jaw && (step.jaw.play || step.jaw.controls) && <JawControls key={stepIndex} step={step.jaw} />}
      {g.surgery && <StepPlayer />}
      {g.surgery?.injections && (
        <TermScope key={`i${stepIndex}`} texts={g.surgery.injections.flatMap((x) => [x.into, x.to])} context={context}>
          <Injections depths={depths} />
        </TermScope>
      )}
      {g.surgery?.notes?.[stepIndex] && <Instruments key={`t${stepIndex}`} names={g.surgery.notes[stepIndex].instruments} />}
      {g.surgery?.notes?.[stepIndex] && <StepDetails key={stepIndex} n={g.surgery.notes[stepIndex]} context={context} />}
      <ul className="atlas-guide-legend" aria-label="Colour key — tap to zoom">
        {step.groups.map((gr, i) => (
          <li key={gr.label}>
            <button onClick={() => dispatch({ type: 'guideFocus', group: i })}>
              <span className="atlas-dot" style={{ background: gr.color }} />
              {gr.label}
            </button>
          </li>
        ))}
      </ul>
      <div className="atlas-guide-nav">
        <button className="atlas-btn-tonal" onClick={() => go(stepIndex - 1)} disabled={stepIndex === 0}>
          Back
        </button>
        <button className="atlas-btn-primary" onClick={() => (last ? dispatch({ type: 'guide', id: null }) : go(stepIndex + 1))}>
          {last ? 'Done' : 'Next'}
        </button>
      </div>
    </section>
  );
}

/** Surgery walkthroughs: what the operator does in this step. */
function StepDetails({ n, context }: { context: TermContext; n: { goal: string; actions: string; instruments: string[]; risks: string; pearl?: string } }) {
  const how = n.actions.split(/(?<=\.)\s+(?=[A-Z])/);
  return (
    <details className="atlas-guide-details">
      <summary>Step details</summary>
      <TermScope texts={[n.goal, ...how, n.risks, n.pearl ?? '']} context={context}>
      <dl>
        <dt>Goal</dt>
        <dd>
          <Terms text={n.goal} />
        </dd>
        <dt>How</dt>
        <dd>
          <ol>
            {how.map((x) => (
              <li key={x}>
                <Terms text={x} />
              </li>
            ))}
          </ol>
        </dd>
        <dt>Instruments</dt>
        <dd>{n.instruments.join(' · ')}</dd>
        <dt>Risks</dt>
        <dd>
          <Terms text={n.risks} />
        </dd>
        {n.pearl && (
          <>
            <dt>Tip</dt>
            <dd>
              <Terms text={n.pearl} />
            </dd>
          </>
        )}
      </dl>
      </TermScope>
      <p className="atlas-guide-review">Written for Odont, under review by a dental student — a study aid, not clinical instructions.</p>
    </details>
  );
}
